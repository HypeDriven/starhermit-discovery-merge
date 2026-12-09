// A visit is one private session with two live cabinets. The session sequencer
// owns both trays, so a gift removes and adds the same item in one transition.
function visitState(ctx, members) {
  const ids = members.map(({ id }) => id);
  const trays = members.map(({ id }, i) => {
    const chain = i === 0 ? 'tools' : 'flora';
    const tray = createGame({
      seed: hashString(ctx.sessionId + ':' + id), cols: 4, rows: 3,
      chains: { [chain]: 6 }, generators: [{ cell: 0, chain }],
      pieces: [{ cell: 5, chain, tier: 0 }, { cell: 6, chain, tier: 0 }], requests: [],
    });
    return { name: members[i].displayName || members[i].name, board: tray };
  });
  return { kind: 'visit', summary: { status: 'active' }, ids, trays, revision: 0, gifts: [null, null] };
}

function visitView(state, to) {
  return [{
    to,
    data: {
      type: 'visit-view', revision: state.revision, ended: state.summary.status === 'finished',
      ids: state.ids, gifts: state.gifts,
      trays: state.trays.map(({ name, board }) => ({ name, cols: board.cols, rows: board.rows, cells: board.cells })),
    },
  }];
}

function visitAction(ctx, previous, data) {
  const sender = ctx.message.from;
  const seat = previous.ids.indexOf(sender);
  if (seat < 0) return { ok: false, error: 'visit-not-member' };
  if (data.type === 'visit-sync') return { ok: true, broadcast: visitView(previous, [sender]) };
  if (previous.summary.status !== 'active') return { ok: false, error: 'visit-ended' };
  if (data.revision !== previous.revision) return { ok: false, error: 'visit-changed' };

  const next = cloneState(previous);
  const board = next.trays[seat].board;
  const peer = next.trays[1 - seat].board;
  if (data.type === 'visit-end') {
    next.revision++;
    next.summary.status = 'finished';
    return { ok: true, sessionState: next, broadcast: visitView(next, next.ids), result: { kind: 'finished', reason: 'visit-ended' } };
  }
  if (data.type === 'visit-gift') {
    const piece = Number.isInteger(data.cell) ? board.cells[data.cell] : null;
    if (!isPiece(piece) || piece.webbed || piece.tier < 1) return { ok: false, error: 'visit-no-spare' };
    if (next.gifts[seat]) return { ok: false, error: 'visit-already-gifted' };
    const destination = freeCells(peer)[0];
    if (destination === undefined) return { ok: false, error: 'visit-tray-full' };
    board.cells[data.cell] = null;
    peer.cells[destination] = piece;
    next.gifts[seat] = { chain: piece.chain, tier: piece.tier };
  } else {
    const command = data.command;
    if (data.type !== 'visit-craft' || !command || !['tap', 'merge', 'move'].includes(command.type)) {
      return { ok: false, error: 'visit-command' };
    }
    const result = applyCommand(board, command);
    if (!result.ok) return { ok: false, error: result.error };
    next.trays[seat].board = result.state;
  }
  next.revision++;
  return { ok: true, sessionState: next, broadcast: visitView(next, next.ids) };
}
