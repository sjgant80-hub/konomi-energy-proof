import test from 'node:test';
import assert from 'node:assert/strict';
import { BRANCH, leaves, nodes, repliesPerQuestion, notesPerLeaf, path, leafOf, descend, ratios, verdict, fairness, rulers } from '../kernel/fold.mjs';

test('the ladder is the one the fold defines: 8, 72, 648, 5832 leaves', () => {
  assert.equal(BRANCH, 9);
  assert.deepEqual([0, 1, 2, 3].map(leaves), [8, 72, 648, 5832]);
  assert.equal(leaves(4), 8 * 9 * 9 * 9 * 9);
  assert.equal(leaves(-1), null); assert.equal(leaves(1.5), null); assert.equal(leaves('1'), null); assert.equal(leaves(13), null);
  assert.ok(nodes(0) > leaves(0), 'the centre is a node too');
  assert.equal(nodes(-1), null);
});

test('a question descends, it is not broadcast: eight at the top, nine a level', () => {
  assert.deepEqual([0, 1, 2, 3].map(repliesPerQuestion), [8, 17, 26, 35]);
  assert.equal(repliesPerQuestion(-1), null); assert.equal(repliesPerQuestion(0.5), null);
  // the whole point: the leaves grow nine-fold a level while the replies grow by nine, not nine-fold
  assert.ok(leaves(3) / leaves(0) === 729, 'the leaves multiply');
  assert.ok(repliesPerQuestion(3) / repliesPerQuestion(0) < 5, 'the replies only add up');
});

test('each fold leaves every node holding a ninth of what it held', () => {
  assert.equal(notesPerLeaf(10038, 0), 10038 / 8);
  const a = notesPerLeaf(10038, 1), b = notesPerLeaf(10038, 2);
  assert.ok(Math.abs(a / b - 9) < 1e-9, 'a fold divides what a node holds by nine');
  assert.equal(notesPerLeaf(0, 2), 0);
  assert.equal(notesPerLeaf(-1, 2), null); assert.equal(notesPerLeaf(1.5, 2), null); assert.equal(notesPerLeaf(10, -1), null);
});

test('every route reaches exactly one leaf, and every leaf has exactly one route', () => {
  for (const d of [0, 1, 2]) {
    const seen = new Set();
    for (let l = 0; l < leaves(d); l++) {
      const r = path(l, d);
      assert.equal(r.length, d + 1, 'a route is one step a level');
      assert.ok(r[0] >= 0 && r[0] < 8, 'the first step is one of the eight corners');
      for (let k = 1; k <= d; k++) assert.ok(r[k] >= 0 && r[k] < BRANCH);
      assert.equal(leafOf(r, d), l, 'the route comes back to its own leaf');
      seen.add(r.join('/'));
    }
    assert.equal(seen.size, leaves(d), 'no two leaves share a route');
  }
  assert.equal(path(8, 0), null); assert.equal(path(-1, 1), null); assert.equal(path(0, -1), null);
  assert.equal(leafOf([0], 1), null, 'a route must be one step a level');
  assert.equal(leafOf([8, 0], 1), null, 'there is no ninth corner at the top');
  assert.equal(leafOf([0, 9], 1), null, 'there is no tenth branch below');
  assert.equal(leafOf([0, -1], 1), null); assert.equal(leafOf('x', 1), null); assert.equal(leafOf([0.5], 0), null);
});

test('the descent spends what it says and stops where a level answers nothing', () => {
  const all = descend(2, (k, width) => ({ pick: 0, replies: width }));
  assert.equal(all.refused, false); assert.equal(all.hops, 3);
  assert.equal(all.replies, 8 + 9 + 9); assert.equal(all.leaf, 0);
  const last = descend(1, (k, width) => ({ pick: width - 1, replies: width }));
  assert.equal(last.leaf, leaves(1) - 1, 'the last branch at every level is the last leaf');
  const stops = descend(2, (k, width) => (k === 1 ? null : { pick: 0, replies: width }));
  assert.equal(stops.refused, true); assert.equal(stops.stoppedAt, 1);
  assert.equal(stops.replies, 8, 'it is charged only for the levels it actually asked');
  const bad = descend(1, (k, width) => ({ pick: width, replies: width }));
  assert.equal(bad.refused, true, 'a branch that does not exist is a refusal, not a wrong leaf');
  assert.equal(descend(1, () => { throw new Error('a node fell over'); }), null);
  assert.equal(descend(-1, () => ({ pick: 0 })), null); assert.equal(descend(1, null), null); assert.equal(descend(1, 'x'), null);
  const noReplies = descend(0, () => ({ pick: 0 }));
  assert.equal(noReplies.replies, 8, 'a level that does not say what it spent is charged its full width');
});

test('the steps between depths are what the prediction is about', () => {
  const c = [{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.5 }, { depth: 2, whPerThousand: 0.25 }];
  const r = ratios(c);
  assert.equal(r.length, 2); assert.equal(r[0].ratio, 0.5); assert.equal(r[1].ratio, 0.5);
  assert.equal(r[0].from, 0); assert.equal(r[0].to, 1);
  assert.equal(ratios([c[0]]), null, 'one depth is no curve');
  assert.equal(ratios(null), null);
  assert.equal(ratios([{ depth: 0, whPerThousand: 0 }, { depth: 1, whPerThousand: 1 }]), null, 'nothing cannot be divided into');
  assert.equal(ratios([{ depth: 0, whPerThousand: 'x' }, { depth: 1, whPerThousand: 1 }]), null);
});

test('the sealed prediction is judged, and a curve going the other way fails it', () => {
  const falling = [{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.618 }, { depth: 2, whPerThousand: 0.382 }];
  const v = verdict(falling, 0.618, 0.12);
  assert.equal(v.H1, true); assert.equal(v.H2, true); assert.equal(v.meanWithin, true);
  // what this build actually measured: every step above 1
  const rising = [{ depth: 0, whPerThousand: 0.1410 }, { depth: 1, whPerThousand: 0.2307 }, { depth: 2, whPerThousand: 0.3276 }];
  const r = verdict(rising, 0.618, 0.12);
  assert.equal(r.H1, false, 'a curve that rises does not fall');
  assert.equal(r.H2, false); assert.equal(r.meanWithin, false);
  assert.ok(r.meanRatio > 1);
  // a fall at the wrong ratio fails H2 while passing H1 — the two are not the same claim
  const wrongRatio = [{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.9 }];
  const w = verdict(wrongRatio, 0.618, 0.12);
  assert.equal(w.H1, true); assert.equal(w.H2, false);
  // exactly on the edge of the window is inside it
  const edge = verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.738 }], 0.618, 0.12);
  assert.equal(edge.H2, true, 'the edge of the declared window is inside it');
  const past = verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.7381 }], 0.618, 0.12);
  assert.equal(past.H2, false);
  assert.equal(verdict(null, 0.618, 0.12), null); assert.equal(verdict(falling, 'x', 0.12), null); assert.equal(verdict(falling, 0.618, -1), null);
});

test('the depth bounds sit exactly where they are written', () => {
  // twelve is the deepest fold these functions accept, and twelve itself is accepted
  for (const fn of [leaves, nodes, repliesPerQuestion]) {
    assert.ok(Number.isFinite(fn(12)), 'depth twelve is inside the bound');
    assert.equal(fn(13), null, 'thirteen is past it');
    assert.equal(fn(-1), null);
  }
  assert.equal(leaves(12), 8 * Math.pow(9, 12));
  assert.ok(Number.isFinite(notesPerLeaf(10, 12)));
  assert.equal(notesPerLeaf(10, 13), null);
  assert.ok(descend(12, (k, w) => ({ pick: 0, replies: w })) !== null, 'a fold twelve deep still descends');
  assert.equal(descend(13, (k, w) => ({ pick: 0, replies: w })), null);
});

test('nodes counts the centres as well as the leaves, exactly', () => {
  // depth 0: one top centre and eight leaves
  assert.equal(nodes(0), 9);
  // each fold adds the level's own centres as well as its leaves, so the count is not just the leaves
  assert.ok(nodes(1) > leaves(1), 'a folded mesh has more nodes than leaves');
  assert.ok(nodes(2) > nodes(1) && nodes(1) > nodes(0), 'folding only adds nodes');
  assert.equal(nodes(1), 1 + 8 + 8 + 72);
  assert.equal(nodes(2), 1 + 8 + 8 + 72 + 72 + 648);
});

test('each guard in a route refuses on its own, not only all together', () => {
  assert.equal(path(1.5, 1), null, 'half a leaf is no leaf');
  assert.equal(path(-1, 1), null);
  assert.equal(path(leaves(1), 1), null, 'one past the last leaf');
  assert.equal(path(0, 13), null, 'no such depth');
  assert.ok(path(leaves(1) - 1, 1) !== null, 'the last leaf itself is fine');
  assert.equal(leafOf(null, 1), null);
  assert.equal(leafOf('0/0', 1), null, 'a route is a list, not a string');
  assert.equal(leafOf([0], 1), null, 'too short');
  assert.equal(leafOf([0, 0, 0], 1), null, 'too long');
  assert.equal(leafOf([0, 0], 13), null, 'no such depth');
  assert.ok(leafOf([0, 0], 1) === 0);
  assert.equal(descend(1, 42), null, 'a number cannot answer a level');
  assert.equal(descend(1, {}), null);
});

test('the prediction is judged at its exact edges', () => {
  // a step of exactly 1 is not a fall
  const level = verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 1 }], 0.618, 0.12);
  assert.equal(level.H1, false, 'spending exactly the same is not spending less');
  assert.equal(verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.9999 }], 0.618, 0.12).H1, true);
  // a mean exactly on the edge of the declared window is inside it
  const onEdge = verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.738 }], 0.618, 0.12);
  assert.equal(onEdge.meanWithin, true, 'exactly on the edge is inside the window');
  const past = verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.7381 }], 0.618, 0.12);
  assert.equal(past.meanWithin, false);
  // a tolerance of exactly zero is a real bar, not a missing one
  const exact = verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.618 }], 0.618, 0);
  assert.notEqual(exact, null, 'no tolerance at all is still a tolerance');
  assert.equal(exact.H2, true);
  assert.equal(verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.619 }], 0.618, 0).H2, false);
  assert.equal(verdict([{ depth: 0, whPerThousand: 1 }, { depth: 1, whPerThousand: 0.618 }], 0.618, -0.0001), null);
});

test('a level that answers badly is refused in every way it can answer badly', () => {
  const ok = (k, w) => ({ pick: 0, replies: w });
  for (const [what, bad] of [
    ['nothing at all', () => null],
    ['undefined', () => undefined],
    ['a branch below zero', (k, w) => ({ pick: -1, replies: w })],
    ['half a branch', (k, w) => ({ pick: 0.5, replies: w })],
    ['a branch past the last', (k, w) => ({ pick: w, replies: w })],
    ['a branch far past the last', (k, w) => ({ pick: w + 99, replies: w })],
    ['no branch at all', (k, w) => ({ replies: w })],
    ['a branch that is a word', (k, w) => ({ pick: 'first', replies: w })],
  ]) {
    const r = descend(2, (k, w, route) => (k === 1 ? bad(k, w) : ok(k, w)));
    assert.equal(r.refused, true, `a level answering ${what} must refuse the descent`);
    assert.equal(r.stoppedAt, 1, `and must stop where it happened (${what})`);
    assert.equal(r.leaf, undefined, `and must not pretend to have reached a leaf (${what})`);
  }
  const good = descend(2, ok);
  assert.equal(good.refused, false); assert.equal(good.leaf, 0);
});

test('a curve with a hole in it is no curve, whichever end the hole is at', () => {
  const good = { depth: 0, whPerThousand: 1 }, next = { depth: 1, whPerThousand: 0.5 };
  assert.equal(ratios([null, next]), null, 'a missing first point');
  assert.equal(ratios([good, null]), null, 'a missing second point');
  assert.equal(ratios([undefined, next]), null);
  assert.equal(ratios([good, { depth: 1 }]), null, 'a point with no figure');
  assert.equal(ratios([{ depth: 0 }, next]), null);
  assert.equal(ratios([good, { depth: 1, whPerThousand: NaN }]), null, 'a figure that is not a number');
  assert.equal(ratios([{ depth: 0, whPerThousand: Infinity }, next]), null);
  assert.equal(ratios([{ depth: 0, whPerThousand: 0 }, next]), null, 'nothing cannot be divided into');
  assert.ok(ratios([good, { depth: 1, whPerThousand: 0 }]) !== null, 'but a later zero is a real reading');
  assert.equal(ratios([good, next])[0].ratio, 0.5);
});

// ---- the fairness gate: a depth whose leaves are not all holding corpus is measuring empty air ----------------
test('fairness is the share of leaves actually holding corpus, and refuses a reading it cannot make', () => {
  assert.equal(fairness({ leaves: 8, leavesHolding: 8 }), 1);
  assert.equal(fairness({ leaves: 5832, leavesHolding: 4791 }), 4791 / 5832);
  assert.equal(fairness({ leaves: 8, leavesHolding: 0 }), 0, 'a fold holding nothing is a real reading of zero');
  for (const bad of [null, undefined, {}, { leaves: 8 }, { leavesHolding: 8 },
    { leaves: 0, leavesHolding: 0 }, { leaves: -8, leavesHolding: 1 },
    { leaves: 8, leavesHolding: 9 }, { leaves: 8, leavesHolding: -1 },
    { leaves: 8, leavesHolding: NaN }, { leaves: NaN, leavesHolding: 8 }]) {
    assert.equal(fairness(bad), null, `must refuse ${JSON.stringify(bad)}`);
  }
});

const CURVE = [
  { depth: 0, leaves: 8, leavesHolding: 8, repliesPerQuestion: 9, whPerThousand: 0.14099556944166666 },
  { depth: 1, leaves: 72, leavesHolding: 72, repliesPerQuestion: 18, whPerThousand: 0.23070378858055554 },
  { depth: 2, leaves: 648, leavesHolding: 648, repliesPerQuestion: 27, whPerThousand: 0.32763773070833335 },
  { depth: 3, leaves: 5832, leavesHolding: 4791, repliesPerQuestion: 36, whPerThousand: 0.5253975655888888 },
];

test('rulers reads the one measured curve against every denominator it could be divided by', () => {
  const r = rulers(CURVE, 0.618, 0.12);
  assert.equal(r.sealedRuler, 'answers', 'the sealed ruler is named, so swapping it cannot pass unnoticed');
  assert.deepEqual(r.rulers.map((x) => x.name), ['answers', 'replies', 'leaves']);
  const by = Object.fromEntries(r.rulers.map((x) => [x.name, x]));
  // per answer: the delivered task is identical at every depth, so this is the cost of the same work
  assert.ok(Math.abs(by.answers.meanRatio - 1.5533) < 1e-3, `per answer ${by.answers.meanRatio}`);
  // per reply: dividing by the mesh's own internal messages flattens it, and it is still not a fall
  assert.ok(Math.abs(by.replies.meanRatio - 0.9892) < 1e-3, `per reply ${by.replies.meanRatio}`);
  assert.equal(by.replies.falls, false, 'flat is not a fall');
  // per leaf: dividing by the node count makes any mesh look efficient by growing it
  assert.ok(Math.abs(by.leaves.meanRatio - 0.1726) < 1e-3, `per leaf ${by.leaves.meanRatio}`);
  assert.equal(by.leaves.falls, true, 'it does fall, because the denominator grew nine-fold a step');
});

test('the prediction fails under every ruler, so the result does not depend on the choice', () => {
  const r = rulers(CURVE, 0.618, 0.12);
  assert.equal(r.anyWithinWindow, false);
  for (const x of r.rulers) {
    assert.equal(x.withinWindow, false, `${x.name} must sit outside 0.498..0.738, mean ${x.meanRatio}`);
    assert.equal(x.fair.withinWindow, false, `${x.name} on fully-populated ground too, mean ${x.fair.meanRatio}`);
  }
});

test('only the fully-populated depths count as fair ground, and the refutation survives there alone', () => {
  const r = rulers(CURVE, 0.618, 0.12);
  assert.deepEqual(r.fullyPopulated, [0, 1, 2], 'depth 3 has 1,041 empty leaves');
  assert.deepEqual(r.fairness.map((f) => f.counts), [true, true, true, false]);
  assert.equal(r.fairness[3].share, 4791 / 5832);
  const by = Object.fromEntries(r.rulers.map((x) => [x.name, x]));
  assert.deepEqual(by.answers.fair.depths, [0, 1, 2]);
  assert.equal(by.answers.fair.steps.length, 2, 'two steps across three fair depths');
  assert.ok(Math.abs(by.answers.fair.meanRatio - 1.5282) < 1e-3, `fair per answer ${by.answers.fair.meanRatio}`);
  assert.equal(by.answers.fair.falls, false, 'it rises on perfectly fair ground as well');
});

test('rulers refuses any curve it cannot honestly divide, rather than returning a number', () => {
  assert.equal(rulers(CURVE.slice(0, 1), 0.618, 0.12), null, 'one point is no curve');
  assert.equal(rulers(null, 0.618, 0.12), null);
  assert.equal(rulers(undefined, 0.618, 0.12), null);
  assert.equal(rulers(CURVE, NaN, 0.12), null, 'no target is no prediction to judge');
  assert.equal(rulers(CURVE, 0.618, NaN), null);
  assert.equal(rulers(CURVE, 0.618, -0.1), null, 'a negative tolerance is no window');
  // every bad field, at every position, and the LAST position especially: a trailing zero is the one place a
  // ratio can still be computed from nonsense, so a guard that only covers the middle is no guard
  for (const at of [0, 2, CURVE.length - 1]) {
    const hole = (k, v) => CURVE.map((c, i) => (i === at ? { ...c, [k]: v } : c));
    for (const [k, v] of [['whPerThousand', 0], ['whPerThousand', NaN], ['whPerThousand', -1],
      ['whPerThousand', undefined], ['leaves', 0], ['leaves', NaN], ['leaves', -8],
      ['repliesPerQuestion', 0], ['repliesPerQuestion', NaN], ['repliesPerQuestion', -9],
      ['repliesPerQuestion', undefined], ['leavesHolding', NaN], ['leavesHolding', undefined]]) {
      assert.equal(rulers(hole(k, v), 0.618, 0.12), null, `must refuse ${k}=${v} at position ${at}`);
    }
    assert.equal(rulers(CURVE.map((c, i) => (i === at ? null : c)), 0.618, 0.12), null,
      `a missing row at position ${at} must be refused, not thrown over`);
  }
  assert.equal(rulers([{ ...CURVE[0] }, { ...CURVE[1], leavesHolding: 73 }], 0.618, 0.12), null,
    'more leaves holding than there are leaves is not a reading');
});

test('two points are a curve, and a zero-width window is a window', () => {
  const two = CURVE.slice(0, 2);
  const r = rulers(two, 0.618, 0.12);
  assert.ok(r, 'exactly two depths must be read, not refused for being short');
  assert.equal(r.rulers[0].steps.length, 1);
  assert.ok(Math.abs(r.rulers[0].meanRatio - 1.6362) < 1e-3);
  assert.deepEqual(r.fullyPopulated, [0, 1]);
  assert.ok(r.rulers[0].fair, 'two fully-populated depths are enough fair ground to read');

  const m = rulers(CURVE, 0.618, 0.12).rulers[0].meanRatio;
  const exact = rulers(CURVE, m, 0);
  assert.ok(exact, 'a tolerance of zero is a real window, not a missing one');
  assert.equal(exact.rulers[0].withinWindow, true, 'the mean step sits exactly on that target');
  assert.equal(rulers(CURVE, m - 1e-9, 0).rulers[0].withinWindow, false, 'and a hair off it does not');
});

test('fair ground needs two fully-populated depths, and exactly two is enough', () => {
  const twoFair = CURVE.map((c, i) => (i >= 2 ? { ...c, leavesHolding: c.leaves - 1 } : c));
  const r = rulers(twoFair, 0.618, 0.12);
  assert.deepEqual(r.fullyPopulated, [0, 1], 'only depths 0 and 1 are full here');
  for (const x of r.rulers) {
    assert.ok(x.fair, `${x.name} must read the two fair depths rather than give up`);
    assert.equal(x.fair.steps.length, 1);
  }
  assert.ok(Math.abs(r.rulers[0].fair.meanRatio - 1.6362) < 1e-3);

  const oneFair = CURVE.map((c, i) => (i >= 1 ? { ...c, leavesHolding: c.leaves - 1 } : c));
  const r1 = rulers(oneFair, 0.618, 0.12);
  assert.deepEqual(r1.fullyPopulated, [0]);
  for (const x of r1.rulers) assert.equal(x.fair, null, `${x.name}: one depth is no curve, and none is invented`);
});

test('with fewer than two fully-populated depths there is no fair ground, and none is invented', () => {
  const thin = [{ ...CURVE[0], leavesHolding: 7 }, { ...CURVE[1], leavesHolding: 70 }, CURVE[2]];
  const r = rulers(thin, 0.618, 0.12);
  assert.deepEqual(r.fullyPopulated, [2]);
  for (const x of r.rulers) assert.equal(x.fair, null, `${x.name} must report no fair ground, not a guess`);
  assert.ok(Number.isFinite(r.rulers[0].meanRatio), 'the raw reading is still made');
});
