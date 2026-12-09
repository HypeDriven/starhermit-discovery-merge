// Apprentices walk on the aisle over the tray. Crates obstruct the aisle,
// and the dock is the square where each apprentice starts and hands in items.
function pathsFrom(state, dock, range) {
  const paths = new Map([[dock, []]]);
  const queue = [dock];
  for (const cell of queue) {
    const path = paths.get(cell);
    if (path.length >= range) continue;
    const col = cell % state.cols;
    const neighbors = [
      col > 0 ? cell - 1 : -1,
      col + 1 < state.cols ? cell + 1 : -1,
      cell - state.cols,
      cell + state.cols,
    ];
    for (const next of neighbors) {
      if (next < 0 || next >= state.cells.length || paths.has(next) || state.cells[next]?.kind === 'crate') continue;
      paths.set(next, [...path, next]);
      queue.push(next);
    }
  }
  return paths;
}

export function createApprentices(docks) {
  return docks.map((dock) => ({ dock, cell: dock, rank: 1, job: null }));
}

export function planCollection(state, req, needsPiece) {
  if (!req || req.done) return null;
  let best = null;
  for (const [index, helper] of (state.apprentices || []).entries()) {
    if (helper.job) continue;
    const paths = pathsFrom(state, helper.dock, helper.rank === 1 ? 3 : 10);
    for (const [cell, path] of paths) {
      const item = state.cells[cell];
      if (item?.kind !== 'piece' || item.webbed || needsPiece(req, item) < 0) continue;
      if (state.apprentices.some(({ job }) => job?.itemId === item.id)) continue;
      if (best && best.path.length <= path.length) continue;
      best = { index, itemId: item.id, origin: cell, path };
    }
  }
  return best;
}

export function reservedByApprentice(state, cell) {
  return !!state.apprentices?.some(({ job }) => job?.carried && job.origin === cell);
}

export function fuseApprentices(state) {
  if (state.apprentices?.length !== 2 || state.apprentices.some((helper) => helper.job)) return false;
  state.apprentices = [{ ...state.apprentices[0], rank: 2 }];
  return true;
}

export function advanceApprentices(state, needsPiece, deliver) {
  const events = [];
  for (const helper of state.apprentices) {
    const job = helper.job;
    if (!job) continue;
    if (job.path.length) {
      const from = helper.cell;
      helper.cell = job.path.shift();
      events.push({ type: 'apprentice-walk', from, to: helper.cell });
      continue;
    }
    if (job.returning) {
      const req = state.requests.find((request) => request.id === job.request);
      if (job.carried && req && !req.done && needsPiece(req, job.carried) >= 0) {
        events.push(...deliver(state, req, job.carried, job.origin));
      } else if (job.carried) {
        state.cells[job.origin] = job.carried;
        events.push({ type: 'apprentice-return', cell: job.origin });
      }
      helper.job = null;
      continue;
    }
    const piece = state.cells[job.origin];
    const req = state.requests.find((request) => request.id === job.request);
    if (piece?.id === job.itemId && req && !req.done && needsPiece(req, piece) >= 0) {
      job.carried = piece;
      state.cells[job.origin] = null;
      events.push({ type: 'apprentice-pickup', cell: job.origin, item: piece });
    }
    job.path = job.home;
    job.returning = true;
  }
  return events;
}
