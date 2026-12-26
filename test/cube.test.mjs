import test from 'node:test';
import assert from 'node:assert/strict';
import { VERTICES, OMEGA, BITS, SURE_WEIGHT, addr, neighbours, betterOf, exchange, omegaView, ringView, wireMessages, saturated } from '../kernel/cube.mjs';

const best = (from, id, sure = 'certain', coverage = 0.9, intent = 'answer') => ({ intent, topic: 't' + (id % 3), sure, coverage, id, from });
const eight = (winner = 5) => Array.from({ length: 8 }, (_, i) => (i === winner ? best(i, 100 + i) : best(i, 100 + i, 'unsure', 0.1, 'hold')));

test('the cube is a 3-bit cube: eight corners, three bits, nine nodes with the centre', () => {
  assert.equal(VERTICES, 8); assert.equal(BITS, 3); assert.equal(OMEGA, 8);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(addr), ['000', '001', '010', '011', '100', '101', '110', '111']);
  assert.equal(addr(-1), null); assert.equal(addr(8), null); assert.equal(addr(1.5), null); assert.equal(addr('1'), null);
});

test('every vertex has exactly three neighbours, each one bit away, and neighbouring is mutual', () => {
  for (let i = 0; i < 8; i++) {
    const ns = neighbours(i);
    assert.equal(ns.length, 3);
    assert.deepEqual(ns, [...ns].sort((a, b) => a - b));
    for (const j of ns) {
      const bits = ((i ^ j).toString(2).match(/1/g) || []).length;
      assert.equal(bits, 1, `${i}->${j} must differ in exactly one bit`);
      assert.ok(neighbours(j).includes(i), 'neighbouring is mutual');
    }
    assert.ok(!ns.includes(i), 'a vertex is not its own neighbour');
  }
  assert.equal(neighbours(8), null); assert.equal(neighbours(-1), null); assert.equal(neighbours('x'), null);
});

test('betterOf: an answer beats a hold, then surer wins, then coverage, then the lower vertex', () => {
  assert.equal(betterOf(best(1, 10), best(2, 20, 'certain', 0.99, 'hold')).id, 10);
  assert.equal(betterOf(best(1, 10, 'maybe'), best(2, 20, 'certain')).id, 20);
  assert.equal(betterOf(best(1, 10, 'certain', 0.5), best(2, 20, 'certain', 0.8)).id, 20);
  assert.equal(betterOf(best(1, 10, 'certain', 0.8), best(7, 20, 'certain', 0.8)).from, 1);
  assert.equal(betterOf(null, best(3, 30)).id, 30);
  assert.equal(betterOf(best(3, 30), null).id, 30);
  assert.equal(betterOf(null, null), null);
  assert.equal(SURE_WEIGHT.certain > SURE_WEIGHT.likely && SURE_WEIGHT.likely > SURE_WEIGHT.maybe && SURE_WEIGHT.maybe > SURE_WEIGHT.unsure, true);
});

test('three rounds saturate the cube: every corner reaches every corner, and fewer rounds leave corners blind', () => {
  for (let w = 0; w < 8; w++) {
    const three = exchange(eight(w), 3);
    assert.equal(three.views.length, 8);
    assert.ok(three.views.every((v) => v.id === 100 + w), `after 3 rounds every corner holds the winner from ${w}`);
    const one = exchange(eight(w), 1);
    const reachedIn1 = one.views.filter((v) => v.id === 100 + w).length;
    assert.equal(reachedIn1, 4, 'after 1 round only the winner and its three neighbours hold it');
    const two = exchange(eight(w), 2);
    assert.equal(two.views.filter((v) => v.id === 100 + w).length, 7, 'after 2 rounds all but the opposite corner');
  }
  assert.equal(exchange(eight(0), 0).messages, 0);
  assert.equal(exchange(eight(0), 3).messages, 72, 'eight corners x three neighbours x three rounds');
  assert.equal(exchange(eight(0), 1).messages, 24);
  assert.equal(exchange(null, 3), null); assert.equal(exchange(eight(0), -1), null); assert.equal(exchange([1, 2], 3), null);
});

test('the exchange does not alter what a vertex already held unless a neighbour holds better', () => {
  const start = eight(5);
  const ex = exchange(start, 3);
  assert.equal(start[0].id, 100, 'the input is not mutated');
  assert.equal(start[0].intent, 'hold');
  assert.ok(ex.views[5].id === 105);
});

test('the centre reads all eight in one hop: eight messages, the surest corner wins, the topic by weighted vote', () => {
  const g = omegaView(eight(3));
  assert.equal(g.refused, false); assert.equal(g.id, 103); assert.equal(g.from, 3);
  assert.equal(g.messages, 8); assert.equal(g.hops, 1);
  const allHold = Array.from({ length: 8 }, (_, i) => best(i, 1, 'unsure', 0, 'hold'));
  const r = omegaView(allHold);
  assert.equal(r.refused, true); assert.equal(r.id, -1); assert.equal(r.from, -1); assert.equal(r.messages, 8);
  // the vote: five corners for one topic beat one surer corner on another
  const voters = Array.from({ length: 8 }, (_, i) => (i < 5 ? { intent: 'answer', topic: 'tA', sure: 'maybe', coverage: 0.5, id: i, from: i }
    : i === 7 ? { intent: 'answer', topic: 'tB', sure: 'certain', coverage: 0.99, id: 70, from: 7 }
    : { intent: 'hold', topic: 'tC', sure: 'unsure', coverage: 0, id: -1, from: i }));
  const v = omegaView(voters);
  assert.equal(v.topic, 'tA', 'the topic is the weighted vote of the cube');
  assert.equal(v.id, 70, 'the note comes from the surest corner');
  assert.equal(omegaView(null), null); assert.equal(omegaView([1]), null);
});

test('the ring answers from the corner that was asked, and refuses when that corner holds nothing', () => {
  const ex = exchange(eight(2), 3);
  for (let asked = 0; asked < 8; asked++) assert.equal(ringView(ex, asked).id, 102);
  assert.equal(ringView(ex, 0).hops, 3);
  const one = exchange(eight(2), 1);
  assert.equal(ringView(one, 2 ^ 1).id, 102, 'a neighbour has it after one round');
  assert.equal(ringView(one, 2 ^ 1 ^ 4).refused, true, 'a corner two bits away has not');
  assert.equal(ringView(null, 0), null); assert.equal(ringView(ex, 8), null); assert.equal(ringView(ex, -1), null);
});

test('the wire: the centre is paid once, the ring is paid three rounds across three neighbours', () => {
  assert.equal(wireMessages('omega'), 8);
  assert.equal(wireMessages('ring'), 72);
  assert.equal(wireMessages('ring', 1), 24);
  assert.equal(wireMessages('ring', 0), 0);
  assert.equal(wireMessages('alone'), 0);
  assert.equal(wireMessages('nonsense'), null);
  assert.ok(wireMessages('ring') > wireMessages('omega'), 'the ring costs more wire than the centre');
  assert.equal(wireMessages('ring') / wireMessages('omega'), 9);
});

test('saturated: three rounds or more', () => {
  assert.equal(saturated(0), false); assert.equal(saturated(2), false);
  assert.equal(saturated(3), true); assert.equal(saturated(4), true);
  assert.equal(saturated(2.5), false); assert.equal(saturated('3'), false);
});

test('the boundaries of the fold, exactly where they sit', () => {
  const b = (from, id, sure = 'certain', coverage = 0.9, intent = 'answer') => ({ intent, topic: 't1', sure, coverage, id, from });
  // a tie on every count falls to the one already held, not to the challenger
  assert.equal(betterOf(b(3, 10), b(3, 20)).id, 10, 'an equal vertex index keeps the one already held');
  assert.equal(betterOf(b(3, 10), b(4, 20)).id, 10, 'the lower vertex index wins a tie');
  assert.equal(betterOf(b(4, 10), b(3, 20)).id, 20);
  // a best with no `from` at all still folds, and loses to one that has a lower index
  assert.equal(betterOf({ intent: 'answer', topic: 't1', sure: 'certain', coverage: 0.9, id: 1 }, b(0, 2)).id, 2);
});

test('the centre breaks a tied vote by what it heard first, and counts a hold as no vote', () => {
  // two topics, identical weight: the first the centre meets wins, so the reading is not order-dependent noise
  const tie = Array.from({ length: 8 }, (_, i) => (i === 0 ? { intent: 'answer', topic: 'tFIRST', sure: 'likely', coverage: 0.7, id: 1, from: 0 }
    : i === 1 ? { intent: 'answer', topic: 'tSECOND', sure: 'likely', coverage: 0.7, id: 2, from: 1 }
    : { intent: 'hold', topic: 'tOTHER', sure: 'unsure', coverage: 0, id: -1, from: i }));
  const g = omegaView(tie);
  assert.equal(g.topic, 'tFIRST', 'a tied vote goes to the topic the centre met first');
  assert.equal(g.id, 1, 'and the note comes from that same first, surest corner');
  // a corner that holds adds nothing to any topic's weight
  const oneVoter = Array.from({ length: 8 }, (_, i) => (i === 7 ? { intent: 'answer', topic: 'tONLY', sure: 'unsure', coverage: 0.1, id: 9, from: 7 }
    : { intent: 'hold', topic: 'tLOUD', sure: 'certain', coverage: 0.99, id: -1, from: i }));
  const o = omegaView(oneVoter);
  assert.equal(o.topic, 'tONLY', 'seven holds do not outvote one answer');
  assert.equal(o.refused, false);
});

test('the wire count refuses a number of rounds that is not a number of rounds', () => {
  // a fractional round is not a round: the ring falls back to the cube's own three, never to 8 x 3 x 2.5
  assert.equal(wireMessages('ring', 2.5), 72);
  assert.equal(wireMessages('ring', '2'), 72);
  assert.equal(wireMessages('ring', -1), 72, 'a negative round count is not a round count');
  assert.equal(wireMessages('ring', NaN), 72);
  assert.equal(wireMessages('ring', 2), 48);
});

test('the ring refuses an exchange that is not an exchange, each guard on its own', () => {
  const real = exchange(Array.from({ length: 8 }, (_, i) => ({ intent: 'answer', topic: 't1', sure: 'certain', coverage: 0.5, id: i, from: i })), 3);
  assert.equal(ringView({ views: 'not an array', messages: 0, rounds: 3 }, 0), null, 'views must be a list of what the corners hold');
  assert.equal(ringView({ messages: 0, rounds: 3 }, 0), null, 'an exchange with no views is no exchange');
  assert.equal(ringView(real, 1.5), null, 'half a corner is not a corner');
  assert.equal(ringView(real, 8), null);
  assert.ok(ringView(real, 0) && ringView(real, 0).refused === false, 'and a real one still answers');
});
