import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';

const script = new Script(readFileSync(new URL('../score-script.js', import.meta.url), 'utf8'));
const people = [{ id: 'a', name: 'alpha', displayName: 'Author' }, { id: 'b', name: 'beta', displayName: 'Visitor' }];
function invoke(method, data) {
  const realm = createContext({ context: JSON.parse(JSON.stringify(data)) });
  script.runInContext(realm);
  return JSON.parse(new Script(`JSON.stringify(game.${method}(context))`).runInContext(realm));
}
function start(peopleInVisit = people) {
  return invoke('createSession', { sessionId: 'visit-fixture', players: peopleInVisit }).sessionState;
}
function act(state, from, type, fields = {}) {
  return invoke('onPlayerMessage', {
    sessionId: 'visit-fixture', players: people, sessionState: state,
    message: { from, data: { type, revision: state.revision, ...fields } },
  });
}

test('the visit server moves a crafted gift between authenticated cabinets exactly once', () => {
  let state = start();
  assert.equal(act(state, 'outsider', 'visit-sync').ok, false);
  assert.deepEqual(act(state, 'a', 'visit-sync').broadcast[0].to, ['a']);
  assert.equal(act(state, 'a', 'visit-gift', { cell: 5 }).error, 'visit-no-spare');
  state = act(state, 'a', 'visit-craft', { command: { type: 'merge', from: 5, to: 6 } }).sessionState;
  const piece = state.trays[0].board.cells[6];
  assert.equal(piece.tier, 1);
  assert.equal(act(state, 'b', 'visit-gift', { cell: 6 }).error, 'visit-no-spare');
  const gift = act(state, 'a', 'visit-gift', { cell: 6 });
  assert.equal(gift.ok, true);
  assert.deepEqual(gift.broadcast[0].to, ['a', 'b']);
  assert.equal(gift.sessionState.trays[0].board.cells[6], null);
  assert.deepEqual(gift.sessionState.trays[1].board.cells[1], piece);
  assert.equal(gift.sessionState.gifts[0].chain, 'tools');
  assert.equal(act(gift.sessionState, 'a', 'visit-gift', { cell: 6, revision: state.revision }).error, 'visit-changed');
  const reloaded = act(JSON.parse(JSON.stringify(gift.sessionState)), 'b', 'visit-sync').broadcast[0].data;
  assert.deepEqual(reloaded.trays[1].cells[1], piece);
  const reply = act(gift.sessionState, 'b', 'visit-end');
  assert.equal(reply.result.kind, 'finished');
  assert.equal(act(reply.sessionState, 'b', 'visit-craft').error, 'visit-ended');
});

test('a full target leaves the spare in place and a previous gift forbids a second one', () => {
  let state = start();
  state = act(state, 'a', 'visit-craft', { command: { type: 'merge', from: 5, to: 6 } }).sessionState;
  const peer = state.trays[1].board;
  const snapshot = peer.cells.slice();
  peer.cells.fill(peer.cells[5]);
  assert.equal(act(state, 'a', 'visit-gift', { cell: 6 }).error, 'visit-tray-full');
  assert.equal(state.trays[0].board.cells[6].tier, 1);
  peer.cells = snapshot;
  state.gifts[0] = { chain: 'tools', tier: 1 };
  assert.equal(act(state, 'a', 'visit-gift', { cell: 6 }).error, 'visit-already-gifted');
});

test('single-player results retain their existing score path', () => {
  const state = start([people[0], { id: 'house', ai: true }]);
  const result = act(state, 'a', 'result', { scores: { 'high-score': 572 } });
  assert.equal(result.scores['high-score'].a, 572);
  assert.equal(result.result.kind, 'finished');
});
