// The save document on the engine (node --test): the browser build's cloud
// slot (the JS SDK's saveJSON of persist.js's checksummed document) is read
// by parseSave and merged with this device's copy (mergeSaves: progress only
// grows), and a merged document sealed as native/platform.ts seals it passes
// the checksum again. The session's clock is injectable (the engine's fixed
// steps).
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashState } from '../src/engine/rng.js';
import { SAVE_VERSION, mergeSaves, parseSave } from '../src/persist.js';
import { GameSession, clock } from '../src/session.js';
import { journeyLevel, hiddenLevel, fortnightLevel, practiceLevel, sideOffers } from '../src/content.js';
import { galleryItems, placeExhibit } from '../src/gallery.js';

const seal = (doc) => { const { checksum, ...rest } = doc; const body = { ...rest, version: SAVE_VERSION }; return { ...body, checksum: hashState(body) }; };
const old = seal({
  version: 1, settings: { music: 0.4, domBoard: true, cameraTilt: 'top' },
  journey: { completed: { 0: { score: 400, moves: 9, seconds: 30 }, 1: { score: 300, moves: 12, seconds: 50 } }, bests: {} },
  dailies: { '2026-10-20': { score: 900, completed: true } }, dailyStreakDays: ['2026-10-20'],
  codex: { tools: 3 }, achievements: { 'first-restore': '2026-10-01T00:00:00.000Z' },
  stats: { sessions: 5, merges: 40, websCleared: 2, lessonsDone: { 'learn-1': true } }, leaderboardLocal: [],
});

test('catalog progress starts empty in old saves and keeps the best result from either device', () => {
  assert.deepEqual(parseSave(old).catalog, {});
  const remote = parseSave(seal({ catalog: { 0: { score: 200 }, 1: { score: 400 } } }));
  const local = parseSave(seal({ catalog: { 0: { score: 300 }, 18: { score: 220 } } }));
  assert.deepEqual(mergeSaves(remote, local).catalog, { 0: { score: 300 }, 1: { score: 400 }, 18: { score: 220 } });
});

test('restored exhibits unlock and upgrade without losing their placement', () => {
  const gallery = parseSave(old).gallery;
  assert.deepEqual(galleryItems(0, gallery), []);
  assert.equal(placeExhibit(gallery, 0, 'lantern', 22, 68, 5), null);
  assert.deepEqual(galleryItems(1, gallery).map(({ id }) => id), ['lantern']);
  const moved = placeExhibit(gallery, 1, 'lantern', 22, 68, 5);
  const upgraded = galleryItems(10, moved)[0];
  assert.deepEqual(upgraded, { id: 'lantern', chain: 'tools', tier: 3, upgraded: true, x: 22, y: 68 });
  assert.deepEqual(parseSave(seal({ gallery: moved })).gallery, moved);
});

test('gallery save conflicts keep the newest position of each exhibit', () => {
  const first = placeExhibit({}, 5, 'lantern', 22, 68, 5);
  const later = placeExhibit(first, 5, 'lantern', 900, -2, 9);
  const remote = placeExhibit(later, 5, 'fern', 34, 67, 7);
  const merged = mergeSaves(parseSave(seal({ gallery: remote })), parseSave(seal({ gallery: first })));
  assert.deepEqual(merged.gallery, { lantern: { x: 100, y: 0, edited: 9 }, fern: { x: 34, y: 67, edited: 7 } });
  assert.deepEqual(parseSave(seal({ gallery: { fern: { x: 900, y: 1, edited: 5 }, unknown: first.lantern } })).gallery, {});
});

test('the browser build’s cloud document parses (object or JSON text)', () => {
  assert.equal(parseSave(old).journey.completed[1].score, 300);
  assert.equal(parseSave(JSON.stringify(old)).codex.tools, 3);
  assert.equal(parseSave({ ...old, checksum: 'bad' }), null);
});

test('fortnight bests merge by period and a paused cabinet retains its chain', () => {
  assert.deepEqual(parseSave(old).fortnights, {});
  const remote = parseSave(seal({ fortnights: { '2026-01-01': 420 } }));
  const local = parseSave(seal({ fortnights: { '2026-01-01': 400, '2026-01-15': 550 } }));
  assert.deepEqual(mergeSaves(remote, local).fortnights, { '2026-01-01': 420, '2026-01-15': 550 });
  const session = GameSession.restore(new GameSession(fortnightLevel('2026-01-14')).snapshot());
  assert.deepEqual(Object.keys(session.state.chains), ['coast']);
  assert.equal(session.level.id, 'fortnight-2026-01-01');
});

test('side completions survive a profile merge and establish an undo checkpoint', () => {
  assert.deepEqual(parseSave(old).sideOrdersDone, {});
  const merge = mergeSaves(parseSave(seal({ sideOrdersDone: { 'side-tools': true } })),
    parseSave(seal({ sideOrdersDone: { 'visitor-2026-01-05': true } })));
  assert.deepEqual(merge.sideOrdersDone, { 'side-tools': true, 'visitor-2026-01-05': true });
  const practice = practiceLevel('easy', 55);
  const order = sideOffers('2026-01-05').find((offer) => offer.id === 'side-tools');
  const occupied = new Set([...practice.crates, ...practice.generators.map((g) => g.cell), ...practice.pieces.map((p) => p.cell)]);
  const cell = Array.from({ length: practice.cols * practice.rows }, (_, i) => i).find((i) => !occupied.has(i));
  const session = new GameSession({ ...practice, sideOrders: [order], pieces: [...practice.pieces, { cell, chain: order.chain, tier: order.tier }] }, { allowUndo: true });
  assert.equal(session.dispatch({ type: 'deliver', request: order.id, cell }).ok, true);
  assert.equal(session.canUndo(), false);
  assert.equal(GameSession.restore(session.snapshot()).state.sideOrders[0].done, true);
});

test('merging keeps the better of both and seals again', () => {
  const local = parseSave(seal({
    version: 1, settings: {}, journey: { completed: { 0: { score: 500, moves: 8, seconds: 25 } }, bests: {} },
    dailies: {}, dailyStreakDays: ['2026-10-26'], codex: { tools: 1, flora: 2 }, achievements: {},
    stats: { sessions: 2, merges: 10, websCleared: 5, lessonsDone: {} }, leaderboardLocal: [],
  }));
  const m = mergeSaves(parseSave(old), local);
  assert.equal(m.journey.completed[0].score, 500);
  assert.equal(m.journey.completed[1].score, 300);
  assert.deepEqual(m.dailyStreakDays, ['2026-10-20', '2026-10-26']);
  assert.deepEqual(m.codex, { tools: 3, flora: 2 });
  assert.equal(m.stats.websCleared, 5);
  assert.ok(m.achievements['first-restore']);
  assert.ok(parseSave(seal(m)));
});

test('the session reads the injected clock', () => {
  const was = clock.now;
  let t = 1000;
  clock.now = () => t;
  try {
    const s = new GameSession(journeyLevel(0));
    s.start(); s.resume();
    t += 12_400;
    assert.equal(s.elapsedSeconds(), 12);
    s.pause(); t += 60_000; s.resume(); t += 1000;
    assert.equal(s.elapsedSeconds(), 13);
  } finally { clock.now = was; }
});

test('hidden board and statue progress survives migration and merges across devices', () => {
  assert.deepEqual(parseSave(old).statues, {});
  assert.deepEqual(parseSave(old).hiddenBoards, {});
  const first = parseSave(seal({ ...parseSave(old), statues: { 'brass-hare': true }, hiddenBoards: { 'false-bottom': true } }));
  const second = parseSave(seal({ ...parseSave(old), statues: { 'jade-frog': true }, hiddenBoards: { 'hinged-herbarium': true } }));
  const combined = parseSave(seal(mergeSaves(first, second)));
  assert.deepEqual(combined.statues, { 'brass-hare': true, 'jade-frog': true });
  assert.deepEqual(combined.hiddenBoards, { 'false-bottom': true, 'hinged-herbarium': true });
});

test('the first action after a fresh runtime restores a board without reusing a command ID', () => {
  const level = hiddenLevel('false-bottom');
  const original = new GameSession(level);
  assert.ok(original.dispatch({ type: 'merge', from: 5, to: 6 }, 'c1').ok);
  const snapshot = JSON.parse(original.snapshot());
  // Cover a full prefix regardless of the sequence consumed by earlier tests.
  snapshot.log = Array.from({ length: 100 }, (_, index) => ({ id: `c${index + 1}` }));
  const round = GameSession.restore(JSON.stringify(snapshot));
  assert.ok(round.dispatch({ type: 'tap', cell: 0 }).ok);
  assert.equal(round.state.stats.spawns, 1);
});
