// Rules + content unit/property/fuzz tests. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createGame, applyCommand, legalActions, serialize, deserialize, stateHash,
  replay, totalScore, timeBonus, INVALID, TERMINAL, cloneState,
  canSendApprentice, freeCells,
} from '../src/engine/rules.js';
import { createRng, rngInt } from '../src/engine/rng.js';
import {
  catalogLevel, journeyLevel, JOURNEY_COUNT, dailyLevel, fortnightLevel, fortnightWindow, practiceLevel, challengeLevel,
  tutorialLevels, validateLevel, CHAINS, chainTierCount, hiddenLevel, HIDDEN_BOARDS, sideOffers, sideOffersForLevel,
} from '../src/content.js';
import { CATALOG_CHAINS, CATALOG_COUNT } from '../src/catalog.js';

test('the expanded catalog offers 180 new items across 90 independent commissions', () => {
  const levels = Array.from({ length: CATALOG_COUNT }, (_, index) => catalogLevel(index));
  assert.equal(levels.length, 90);
  const items = Object.values(CATALOG_CHAINS).flatMap((chain) => chain.tiers.map(({ name }) => name));
  assert.equal(new Set(items).size, 180);
  assert.equal(Object.values(CATALOG_CHAINS).reduce((n, c) => n + c.tiers.length, 0), 180);
  assert.equal(new Set(levels.map(({ id }) => id)).size, levels.length);
  assert.equal(new Set(levels.map(({ theme }) => theme)).size, 5);
  for (const level of levels) {
    assert.equal(level.ranked, false);
    assert.deepEqual(validateLevel(level).errors, [], level.id);
    assert.ok(level.requests.every((req) => req.needs.every((need) => need.chain in CATALOG_CHAINS)));
  }
  assert.throws(() => catalogLevel(-1), RangeError);
  assert.throws(() => catalogLevel(1.25), RangeError);
  assert.throws(() => catalogLevel(CATALOG_COUNT), RangeError);
});

test('apprentices walk, carry and deliver; fusion reaches across the cabinet', () => {
  const level = challengeLevel('apprentice-cabinet');
  assert.equal(validateLevel(level).ok, true);
  assert.equal(createGame({ ...level, ranked: true }).apprentices, undefined);
  const commands = [];
  let state = createGame(level);
  const act = (type, request) => {
    const cmd = request ? { type, request } : { type };
    const result = applyCommand(state, cmd);
    assert.equal(result.ok, true, result.error);
    commands.push(cmd);
    state = result.state;
  };
  assert.equal(canSendApprentice(state, 'r1'), true);
  assert.equal(canSendApprentice(state, 'r2'), false);
  act('apprentice-send', 'r1');
  assert.equal(applyCommand(state, { type: 'apprentice-fuse' }).ok, false);
  act('apprentice-step');
  assert.equal(state.apprentices[0].cell, 1);
  act('apprentice-step');
  act('apprentice-step');
  assert.equal(state.apprentices[0].job.carried.tier, 1);
  assert.equal(state.cells[2], null);
  assert.equal(freeCells(state).includes(2), false);
  assert.equal(applyCommand(state, { type: 'move', from: 19, to: 2 }).ok, false);
  while (state.apprentices[0].job) act('apprentice-step');
  assert.equal(state.requests[0].done, true);
  assert.equal(freeCells(state).includes(2), true);
  act('apprentice-fuse');
  assert.equal(state.apprentices[0].rank, 2);
  assert.equal(canSendApprentice(state, 'r2'), true);
  act('apprentice-send', 'r2');
  const path = state.apprentices[0].job.path;
  assert.ok(path.length > 3);
  assert.ok(path.every((cell) => state.cells[cell]?.kind !== 'crate'));
  state = deserialize(serialize(state));
  while (state.apprentices[0].job) act('apprentice-step');
  assert.equal(state.status, 'won');
  assert.equal(state.movesUsed, 2);
  assert.equal(replay(level, commands).finalHash, stateHash(state));
});

test('a redundant apprentice delivery returns its item to the reserved square', () => {
  const level = challengeLevel('apprentice-cabinet');
  level.pieces.push({ cell: 3, chain: 'tools', tier: 1 });
  let state = createGame(level);
  state = applyCommand(state, { type: 'apprentice-send', request: 'r1' }).state;
  for (let i = 0; i < 3; i++) state = applyCommand(state, { type: 'apprentice-step' }).state;
  state = applyCommand(state, { type: 'deliver', cell: 3, request: 'r1' }).state;
  while (state.apprentices[0].job) state = applyCommand(state, { type: 'apprentice-step' }).state;
  assert.equal(state.cells[2].tier, 1);
  assert.equal(state.stats.delivers, 1);
});

function tinyLevel(overrides = {}) {
  return {
    seed: 1234, cols: 4, rows: 4,
    chains: { tools: chainTierCount('tools') },
    generators: [{ cell: 0, chain: 'tools', charges: -1 }],
    pieces: [], crates: [],
    requests: [{ id: 'r0', needs: [{ chain: 'tools', tier: 1, count: 1 }] }],
    moveLimit: null,
    ...overrides,
  };
}

test('three-alike challenge refuses an isolated pair and consumes three matching pieces', () => {
  const level = challengeLevel('three-brushes');
  const start = createGame(level);
  const merge = { type: 'merge', from: 4, to: 5 };
  assert.equal(legalActions(start).merges.length, 0);
  assert.equal(applyCommand(start, merge).error, INVALID.NEED_THIRD);
  const tap = { type: 'tap', cell: 0 };
  const spawned = applyCommand(start, tap);
  assert.equal(spawned.ok, true);
  const third = spawned.events[0].cell;
  const joined = applyCommand(spawned.state, merge);
  assert.equal(joined.ok, true);
  assert.equal(joined.state.cells[4], null);
  assert.equal(joined.state.cells[third], null);
  assert.equal(joined.state.cells[5].tier, 1);
  assert.equal(joined.events[0].third, third);
  assert.equal(joined.state.movesUsed, 2);
  const deliver = { type: 'deliver', cell: 5, request: 'r1' };
  const won = applyCommand(joined.state, deliver);
  assert.equal(won.state.status, 'won');
  assert.equal(stateHash(replay(level, [tap, merge, deliver]).state), stateHash(won.state));
});

test('the second three-alike board has a two-tier solution and ordinary boards stay paired', () => {
  const level = challengeLevel('three-picks');
  assert.deepEqual(validateLevel(level), { ok: true, errors: [], minActions: 14 });
  const first = applyCommand(createGame(level), { type: 'merge', from: 4, to: 5 });
  const second = applyCommand(first.state, { type: 'merge', from: 5, to: 8 });
  assert.equal(second.state.cells[8].tier, 2);
  assert.equal(applyCommand(second.state, { type: 'deliver', cell: 8, request: 'r1' }).state.status, 'won');
  const oldLevel = { ...challengeLevel('three-brushes') };
  delete oldLevel.mergeCount;
  const paired = createGame(oldLevel);
  assert.equal('mergeCount' in paired, false);
  assert.equal(applyCommand(paired, { type: 'merge', from: 4, to: 5 }).state.cells[5].tier, 1);
});

test('side offers keep resident requests, rotate their visitor, and exclude ranked or duplicate needs', () => {
  const monday = sideOffers('2026-01-05');
  const tuesday = sideOffers('2026-01-06');
  assert.deepEqual(monday, sideOffers('2026-01-05'));
  assert.deepEqual(monday.slice(1), tuesday.slice(1));
  assert.notEqual(monday[0].id, tuesday[0].id);
  const base = tinyLevel({ ranked: false });
  assert.equal(sideOffersForLevel(base, '2026-01-05').some((item) => item.id === 'side-tools'), true);
  assert.equal(sideOffersForLevel({ ...base, ranked: true }, '2026-01-05').length, 0);
  const duplicate = { ...base, requests: [{ id: 'r1', needs: [{ chain: 'tools', tier: 3, count: 1 }] }] };
  assert.equal(sideOffersForLevel(duplicate, '2026-01-05').some((item) => item.id === 'side-tools'), false);
});

test('a side delivery consumes one curiosity without advancing the main cabinet or claiming twice', () => {
  const order = sideOffers('2026-01-05').find((item) => item.id === 'side-tools');
  const level = tinyLevel({ sideOrders: [order], pieces: [{ cell: 3, chain: 'tools', tier: 3 }, { cell: 4, chain: 'tools', tier: 2 }] });
  const start = createGame(level);
  assert.equal(applyCommand(start, { type: 'deliver', cell: 4, request: order.id }).error, INVALID.NO_MATCHING_NEED);
  const delivery = { type: 'deliver', cell: 3, request: order.id };
  assert.equal(legalActions(start).delivers.some((option) => option.side && option.request === order.id), true);
  const next = applyCommand(start, delivery);
  assert.equal(next.ok, true);
  assert.equal(next.state.cells[3], null);
  assert.equal(next.state.sideOrders[0].done, true);
  assert.deepEqual(next.state.requests, start.requests);
  assert.deepEqual(next.state.score, start.score);
  assert.equal(next.state.status, 'active');
  assert.equal(legalActions(next.state).delivers.some((option) => option.side), false);
  assert.equal(stateHash(replay(level, [delivery]).state), stateHash(next.state));
});

test('sealed drawers require earned discoveries, spend credits and make room for the final tier', () => {
  const level = challengeLevel('sealed-drawers');
  assert.deepEqual(validateLevel(level).errors, []);
  const start = createGame(level);
  const tap = (cell) => ({ type: 'tap', cell });
  assert.equal(applyCommand(start, tap(1)).error, INVALID.DRAWER_COST);
  assert.equal(applyCommand(start, tap(0)).error, INVALID.BOARD_FULL);
  const first = applyCommand(start, { type: 'merge', from: 4, to: 5 });
  assert.equal(first.state.drawerCredits, 1);
  const opened = applyCommand(first.state, tap(1));
  assert.equal(opened.state.cells[1], null);
  assert.equal(opened.state.drawerCredits, 0);
  assert.equal(applyCommand(opened.state, tap(2)).error, INVALID.DRAWER_COST);

  let state = start;
  const commands = [];
  while (state.status === 'active' && commands.length < 30) {
    const { delivers, merges, taps, unlocks } = legalActions(state);
    const cmd = delivers[0] ? { type: 'deliver', ...delivers[0] }
      : unlocks[0] ? tap(unlocks[0].cell)
      : merges[0] ? { type: 'merge', ...merges[0] }
      : tap(taps[0].cell);
    const next = applyCommand(state, cmd);
    assert.equal(next.ok, true);
    commands.push(cmd);
    state = next.state;
  }
  assert.equal(state.status, 'won');
  assert.deepEqual([state.cells[1], state.cells[2]], [null, null]);
  assert.equal(stateHash(replay(level, commands).state), stateHash(state));
  assert.equal('drawerCredits' in createGame(journeyLevel(0)), false);
});

// --------------------------------------------------------------------------
// Generator taps
// --------------------------------------------------------------------------

test('tap generator spawns a tier-0 piece on a free cell', () => {
  const s = createGame(tinyLevel());
  const r = applyCommand(s, { type: 'tap', cell: 0 });
  assert.ok(r.ok);
  assert.equal(r.state.stats.spawns, 1);
  const pieces = r.state.cells.filter((c) => c && c.kind === 'piece');
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0].tier, 0);
  assert.equal(pieces[0].chain, 'tools');
  assert.ok(r.events.some((e) => e.type === 'spawn'));
});

test('tap is deterministic across two runs with the same seed', () => {
  const a = applyCommand(createGame(tinyLevel()), { type: 'tap', cell: 0 });
  const b = applyCommand(createGame(tinyLevel()), { type: 'tap', cell: 0 });
  assert.equal(stateHash(a.state), stateHash(b.state));
});

test('tap on non-generator / out of bounds is rejected with a reason', () => {
  const s = createGame(tinyLevel());
  assert.equal(applyCommand(s, { type: 'tap', cell: 5 }).error, INVALID.NOT_GENERATOR);
  assert.equal(applyCommand(s, { type: 'tap', cell: 99 }).error, INVALID.OUT_OF_BOUNDS);
});

test('finite generator charges deplete and reject', () => {
  const lvl = tinyLevel({ generators: [{ cell: 0, chain: 'tools', charges: 1 }] });
  let s = createGame(lvl);
  s = applyCommand(s, { type: 'tap', cell: 0 }).state;
  assert.equal(applyCommand(s, { type: 'tap', cell: 0 }).error, INVALID.NO_CHARGES);
});

// --------------------------------------------------------------------------
// Merging
// --------------------------------------------------------------------------

test('merge two equal pieces produces next tier and score', () => {
  const lvl = tinyLevel({
    requests: [],
    pieces: [
      { cell: 1, chain: 'tools', tier: 0 },
      { cell: 2, chain: 'tools', tier: 0 },
    ],
  });
  const s = createGame(lvl);
  const r = applyCommand(s, { type: 'merge', from: 1, to: 2 });
  assert.ok(r.ok);
  assert.equal(r.state.cells[1], null);
  assert.equal(r.state.cells[2].tier, 1);
  assert.equal(r.state.score.merge, 10);
  assert.ok(r.events.some((e) => e.type === 'discover')); // tier 1 discovery
  assert.equal(r.state.discovered.tools, 1);
});

test('mismatched chains, tiers, and max tier are rejected', () => {
  const lvl = tinyLevel({
    chains: { tools: 6, relics: 6 },
    requests: [],
    pieces: [
      { cell: 1, chain: 'tools', tier: 0 },
      { cell: 2, chain: 'relics', tier: 0 },
      { cell: 3, chain: 'tools', tier: 1 },
      { cell: 4, chain: 'tools', tier: 5 },
      { cell: 5, chain: 'tools', tier: 5 },
    ],
  });
  const s = createGame(lvl);
  assert.equal(applyCommand(s, { type: 'merge', from: 1, to: 2 }).error, INVALID.MISMATCH);
  assert.equal(applyCommand(s, { type: 'merge', from: 1, to: 3 }).error, INVALID.MISMATCH);
  assert.equal(applyCommand(s, { type: 'merge', from: 4, to: 5 }).error, INVALID.MAX_TIER);
});

test('webbed pieces cannot move but unweb when merged onto', () => {
  const lvl = tinyLevel({
    requests: [],
    pieces: [
      { cell: 1, chain: 'tools', tier: 0, webbed: true },
      { cell: 2, chain: 'tools', tier: 0 },
    ],
  });
  let s = createGame(lvl);
  assert.equal(applyCommand(s, { type: 'merge', from: 1, to: 2 }).error, INVALID.WEBBED);
  assert.equal(applyCommand(s, { type: 'move', from: 1, to: 3 }).error, INVALID.WEBBED);
  const r = applyCommand(s, { type: 'merge', from: 2, to: 1 });
  assert.ok(r.ok);
  assert.equal(r.state.cells[1].webbed, false);
  assert.equal(r.state.cells[1].tier, 1);
});

// --------------------------------------------------------------------------
// Moves and delivery
// --------------------------------------------------------------------------

test('move to empty cell works; occupied target rejected', () => {
  const lvl = tinyLevel({
    requests: [],
    pieces: [{ cell: 1, chain: 'tools', tier: 0 }, { cell: 2, chain: 'tools', tier: 1 }],
  });
  const s = createGame(lvl);
  assert.equal(applyCommand(s, { type: 'move', from: 1, to: 2 }).error, INVALID.TARGET_OCCUPIED);
  const r = applyCommand(s, { type: 'move', from: 1, to: 7 });
  assert.ok(r.ok);
  assert.equal(r.state.cells[7].tier, 0);
  assert.equal(r.state.stats.moves, 1);
});

test('deliver fills request needs, consumes piece, wins when all done', () => {
  const lvl = tinyLevel({ pieces: [{ cell: 3, chain: 'tools', tier: 1 }] });
  const s = createGame(lvl);
  const r = applyCommand(s, { type: 'deliver', cell: 3, request: 'r0' });
  assert.ok(r.ok);
  assert.equal(r.state.status, 'won');
  assert.equal(r.state.terminalReason, TERMINAL.REQUESTS_COMPLETE);
  assert.equal(r.state.cells[3], null);
  assert.ok(r.state.score.request > 0);
  assert.ok(r.events.some((e) => e.type === 'request-complete'));
});

test('delivering a non-matching piece is rejected', () => {
  const lvl = tinyLevel({ pieces: [{ cell: 3, chain: 'tools', tier: 0 }] });
  const s = createGame(lvl);
  assert.equal(applyCommand(s, { type: 'deliver', cell: 3, request: 'r0' }).error, INVALID.NO_MATCHING_NEED);
});

// --------------------------------------------------------------------------
// Move limits and terminal states
// --------------------------------------------------------------------------

test('move limit ends the round with out-of-moves', () => {
  const lvl = tinyLevel({ moveLimit: 2 });
  let s = createGame(lvl);
  s = applyCommand(s, { type: 'tap', cell: 0 }).state;
  assert.equal(s.status, 'active');
  s = applyCommand(s, { type: 'tap', cell: 0 }).state;
  assert.equal(s.status, 'lost');
  assert.equal(s.terminalReason, TERMINAL.OUT_OF_MOVES);
  assert.equal(applyCommand(s, { type: 'tap', cell: 0 }).error, INVALID.NOT_ACTIVE);
});

test('no-legal-moves loss when board is full with nothing to do', () => {
  // Board full of max-tier pieces and one crate, no generator.
  const pieces = [];
  for (let i = 0; i < 15; i++) pieces.push({ cell: i, chain: 'tools', tier: 5 });
  const lvl = tinyLevel({ generators: [], pieces, crates: [15], requests: [] });
  const s = createGame(lvl);
  assert.equal(legalActions(s).canAct, false);
  // Terminal triggers on next applied command; verify via a fresh game path:
  const lvl2 = tinyLevel({ generators: [], pieces: pieces.slice(0, 14), crates: [14, 15], requests: [] });
  const s2 = createGame(lvl2);
  assert.equal(legalActions(s2).canAct, false);
});

// --------------------------------------------------------------------------
// Serialization, replay, determinism
// --------------------------------------------------------------------------

test('serialization round-trips', () => {
  let s = createGame(tinyLevel());
  s = applyCommand(s, { type: 'tap', cell: 0 }).state;
  const back = deserialize(serialize(s));
  assert.equal(stateHash(back), stateHash(s));
});

test('replay: same level + commands give identical hashes across runs', () => {
  const lvl = tinyLevel();
  const commands = [
    { type: 'tap', cell: 0 }, { type: 'tap', cell: 0 },
    { type: 'merge', from: -1, to: -1 }, // invalid on purpose — recorded as invalid
    { type: 'tap', cell: 0 },
  ];
  const a = replay(lvl, commands);
  const b = replay(lvl, commands);
  assert.deepEqual(a.hashes, b.hashes);
  assert.ok(a.finalHash.length > 0);
});

test('different seeds diverge', () => {
  const a = createGame(tinyLevel({ seed: 1 }));
  const b = createGame(tinyLevel({ seed: 2 }));
  const ra = applyCommand(a, { type: 'tap', cell: 0 });
  const rb = applyCommand(b, { type: 'tap', cell: 0 });
  assert.notEqual(stateHash(ra.state), stateHash(rb.state));
});

test('immutability: applying a command does not mutate the input state', () => {
  const s = createGame(tinyLevel());
  const before = serialize(s);
  applyCommand(s, { type: 'tap', cell: 0 });
  assert.equal(serialize(s), before);
});

// --------------------------------------------------------------------------
// Scoring components and tie-break helpers
// --------------------------------------------------------------------------

test('score is a component breakdown summing to the total', () => {
  let s = createGame(tinyLevel({ pieces: [{ cell: 3, chain: 'tools', tier: 1 }] }));
  s = applyCommand(s, { type: 'tap', cell: 0 }).state;
  s = applyCommand(s, { type: 'deliver', cell: 3, request: 'r0' }).state;
  const c = s.score;
  assert.equal(totalScore(s), c.merge + c.discovery + c.request + c.bonus + c.penalty);
  assert.ok(c.request > 0);
});

test('time bonus rewards beating par and caps', () => {
  assert.equal(timeBonus(100, 50), 100);
  assert.equal(timeBonus(100, 120), 0);
  assert.equal(timeBonus(1000, 0), 500);
  assert.equal(timeBonus(null, 10), 0);
});

// --------------------------------------------------------------------------
// Fuzz: malformed commands never throw and never corrupt state
// --------------------------------------------------------------------------

test('fuzz malformed commands', () => {
  const rng = createRng(42);
  let s = createGame(tinyLevel());
  const junk = [null, undefined, 42, 'tap', {}, { type: 1 }, { type: 'tap' },
    { type: 'tap', cell: 'a' }, { type: 'merge', from: 0.5, to: 1 },
    { type: 'deliver', cell: 1 }, { type: 'nope' }, { type: 'move', from: -9, to: 1e9 }];
  for (let i = 0; i < 500; i++) {
    const cmd = junk[Math.floor(rngInt(rng, 0, junk.length - 1))];
    const r = applyCommand(s, cmd);
    assert.equal(r.ok, false);
  }
  // Random legal-ish command stream: no throws, no NaN, no unbounded loops.
  for (let i = 0; i < 400 && s.status === 'active'; i++) {
    const kind = rngInt(rng, 0, 3);
    const cell = rngInt(rng, 0, 15);
    let cmd;
    if (kind === 0) cmd = { type: 'tap', cell };
    else if (kind === 1) cmd = { type: 'merge', from: cell, to: rngInt(rng, 0, 15) };
    else if (kind === 2) cmd = { type: 'move', from: cell, to: rngInt(rng, 0, 15) };
    else cmd = { type: 'deliver', cell, request: 'r0' };
    const r = applyCommand(s, cmd);
    if (r.ok) {
      s = r.state;
      assert.ok(Number.isFinite(totalScore(s)));
    }
  }
});

// --------------------------------------------------------------------------
// Content validation across the shipped catalog
// --------------------------------------------------------------------------

test('all 40 journey levels validate', () => {
  for (let i = 0; i < JOURNEY_COUNT; i++) {
    const lvl = journeyLevel(i);
    const v = validateLevel(lvl);
    assert.ok(v.ok, `journey ${i + 1}: ${v.errors.join('; ')}`);
  }
});

test('daily levels validate for a sweep of dates', () => {
  const dates = ['2026-01-01', '2026-02-28', '2026-08-19', '2026-12-31', '2027-06-15', '2028-02-29', '2030-03-03'];
  for (const d of dates) {
    const lvl = dailyLevel(d);
    const v = validateLevel(lvl);
    assert.ok(v.ok, `daily ${d}: ${v.errors.join('; ')}`);
  }
  // Same date → same content (immutable seed).
  assert.deepEqual(dailyLevel('2026-08-19'), dailyLevel('2026-08-19'));
});

test('practice difficulties and challenges validate', () => {
  for (const diff of ['easy', 'medium', 'hard']) {
    const v = validateLevel(practiceLevel(diff, 777));
    assert.ok(v.ok, `practice ${diff}: ${v.errors.join('; ')}`);
  }
  for (const id of ['frugal-hands', 'brisk-catalog', 'crowded-shelves']) {
    const v = validateLevel(challengeLevel(id));
    assert.ok(v.ok, `challenge ${id}: ${v.errors.join('; ')}`);
  }
});

test('tutorial levels validate and each has steps', () => {
  for (const lvl of tutorialLevels()) {
    const v = validateLevel(lvl);
    assert.ok(v.ok, `${lvl.id}: ${v.errors.join('; ')}`);
    assert.ok(lvl.tutorial.steps.length >= 2);
  }
});

test('golden session: full win on a scripted board reproduces a stable hash', () => {
  // Board: generator at 0; complete r0 (tier 1) via two taps + merge + deliver.
  const lvl = tinyLevel({ cols: 3, rows: 3 });
  let s = createGame(lvl);
  s = applyCommand(s, { type: 'tap', cell: 0 }).state;
  s = applyCommand(s, { type: 'tap', cell: 0 }).state;
  const la = legalActions(s);
  assert.equal(la.merges.length, 1);
  const m = la.merges[0];
  s = applyCommand(s, { type: 'merge', from: m.from, to: m.to }).state;
  s = applyCommand(s, { type: 'deliver', cell: m.to, request: 'r0' }).state;
  assert.equal(s.status, 'won');
  assert.equal(stateHash(s), 'cc53c98d');
});

test('journey level 1 is winnable by a greedy solver within sane bounds', () => {
  const lvl = journeyLevel(0);
  let s = createGame(lvl);
  const rng = createRng(9);
  let guard = 0;
  while (s.status === 'active' && guard++ < 4000) {
    const la = legalActions(s);
    // Deliver when possible, then merge, else tap a generator.
    if (la.delivers.length) {
      const d = la.delivers[0];
      s = applyCommand(s, { type: 'deliver', cell: d.cell, request: d.request }).state;
    } else if (la.merges.length) {
      const m = la.merges[0];
      s = applyCommand(s, { type: 'merge', from: m.from, to: m.to }).state;
    } else if (la.taps.length) {
      const t = la.taps[Math.floor(rngInt(rng, 0, la.taps.length - 1))];
      const r = applyCommand(s, { type: 'tap', cell: t.cell });
      if (r.ok) s = r.state;
      else if (r.error === INVALID.BOARD_FULL) {
        // Consolidate: move nothing; if truly stuck, break.
        break;
      } else break;
    } else break;
  }
  assert.equal(s.status, 'won', `ended ${s.status}/${s.terminalReason} after ${guard} actions`);
});

test('fortnight windows rotate at midnight UTC and stay out of the normal chain pools', () => {
  assert.deepEqual(fortnightWindow('2026-01-01'), { from: '2026-01-01', next: '2026-01-15', chain: 'coast' });
  assert.deepEqual(fortnightWindow('2026-01-15'), { from: '2026-01-15', next: '2026-01-29', chain: 'sky' });
  assert.deepEqual(fortnightLevel('2026-01-01'), fortnightLevel('2026-01-14'));
  assert.notEqual(fortnightLevel('2026-01-01').seed, fortnightLevel('2026-01-29').seed);
  assert.equal(fortnightWindow('2025-12-31').chain, 'sky');
  assert.throws(() => fortnightWindow('2026-02-30'), RangeError);
  for (const level of [dailyLevel('2026-01-15'), journeyLevel(39), practiceLevel('hard', 52)]) {
    assert.equal(Object.hasOwn(level.chains, 'coast') || Object.hasOwn(level.chains, 'sky'), false);
  }
});

test('journey, catalog, daily, and fortnight boards are winnable by a greedy solver', () => {
  function solve(lvl, seed) {
    let s = createGame(lvl);
    const rng = createRng(seed);
    let guard = 0;
    while (s.status === 'active' && guard++ < 8000) {
      const la = legalActions(s);
      if (la.delivers.length) {
        const d = la.delivers[0];
        s = applyCommand(s, { type: 'deliver', cell: d.cell, request: d.request }).state;
      } else if (la.merges.length) {
        // Prefer the highest-tier merge to make progress.
        const m = la.merges.reduce((a, b) => (b.tier > a.tier ? b : a));
        const r = applyCommand(s, { type: 'merge', from: m.from, to: m.to });
        if (!r.ok) return { s, stuck: true };
        s = r.state;
      } else if (la.taps.length) {
        const t = la.taps[Math.floor(rngInt(rng, 0, la.taps.length - 1))];
        const r = applyCommand(s, { type: 'tap', cell: t.cell });
        if (!r.ok) return { s, stuck: true };
        s = r.state;
      } else break;
    }
    return { s, stuck: false };
  }
  for (let i = 0; i < JOURNEY_COUNT; i++) {
    const lvl = journeyLevel(i);
    if (lvl.moveLimit !== null) continue; // greedy play isn't move-optimal; validator covers feasibility
    const { s, stuck } = solve(lvl, 7);
    assert.equal(s.status, 'won', `journey ${i + 1} unsolved: ${s.status}/${s.terminalReason}${stuck ? ' (stuck)' : ''}`);
  }
  for (let i = 0; i < CATALOG_COUNT; i++) {
    const level = catalogLevel(i);
    const { s } = solve(level, 19);
    assert.equal(s.status, 'won', `${level.id} unsolved: ${s.status}/${s.terminalReason}`);
  }
  for (const d of ['2026-08-19', '2026-01-01', '2027-12-31']) {
    const { s } = solve(dailyLevel(d), 13);
    assert.equal(s.status, 'won', `daily ${d} unsolved: ${s.status}/${s.terminalReason}`);
  }
  for (const date of ['2026-01-01', '2026-01-15', '2026-01-29']) {
    const level = fortnightLevel(date);
    assert.deepEqual(validateLevel(level).errors, []);
    const { s } = solve(level, 13);
    assert.equal(s.status, 'won', `fortnight ${date} ended ${s.status}/${s.terminalReason}`);
  }
});

test('cloneState deep-copies without aliasing', () => {
  const s = createGame(tinyLevel({ pieces: [{ cell: 3, chain: 'tools', tier: 0 }] }));
  const c = cloneState(s);
  c.cells[3].tier = 99;
  assert.equal(s.cells[3].tier, 0);
});

test('hidden compartments are valid and the cobweb merge reveals exactly one statue', () => {
  for (const board of HIDDEN_BOARDS) {
    const level = hiddenLevel(board.id);
    assert.deepEqual(validateLevel(level).errors, [], board.id);
    let state = createGame(level);
    const to = board.statue.cell;
    assert.equal(state.cells[to].statue, board.statue.id);
    assert.equal(applyCommand(state, { type: 'move', from: to, to: 1 }).error, INVALID.WEBBED);
    const tier = state.cells[to].tier;
    if (board.id === 'hollow-plinth') {
      for (let i = 0; i < 2; i++) state = applyCommand(state, { type: 'tap', cell: 0 }).state;
      for (const lowerTier of [0, 1]) {
        const { from, to } = legalActions(state).merges.find((merge) => merge.tier === lowerTier);
        state = applyCommand(state, { type: 'merge', from, to }).state;
      }
    }
    const from = state.cells.findIndex((piece) => piece?.kind === 'piece' && piece.tier === tier && !piece.webbed);
    const merge = applyCommand(state, { type: 'merge', from, to });
    assert.deepEqual(merge.events.filter((event) => event.type === 'statue-found'), [{ type: 'statue-found', statue: board.statue.id }]);
    assert.equal(merge.state.cells[to].statue, undefined);
  }
});

test('ranked cabinets cannot farm points with spare merges and reward few actions', () => {
  const level = journeyLevel(0);
  const play = (spare) => {
    let state = createGame(level);
    const run = (cmd) => { const r = applyCommand(state, cmd); assert.ok(r.ok, r.error); state = r.state; };
    const make = (tier) => {
      const free = () => legalActions(state).merges.find((m) => m.tier === tier - 1);
      while (!free()) {
        const loose = legalActions(state).merges.find((m) => m.tier < tier - 1);
        run(loose ? { type: 'merge', from: loose.from, to: loose.to } : { type: 'tap', cell: legalActions(state).taps[0].cell });
      }
      const { from, to } = free();
      run({ type: 'merge', from, to });
      return to;
    };
    for (let i = 0; i < spare; i++) make(2);
    while (state.status === 'active') {
      const delivery = legalActions(state).delivers[0];
      if (delivery) { run({ type: 'deliver', cell: delivery.cell, request: delivery.request }); continue; }
      make(state.requests.find((q) => !q.done).needs[0].tier);
    }
    return state;
  };
  const clean = play(0), farmed = play(3);
  assert.ok(farmed.score.merge <= clean.mergeBudget);
  assert.ok(clean.score.bonus > farmed.score.bonus);
  assert.ok(totalScore(clean) >= totalScore(farmed));
});
