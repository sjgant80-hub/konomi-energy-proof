import test from 'node:test';
import assert from 'node:assert/strict';
import { PWH_TO_WH, WH_TO_J, wh, joules, watts, mean, sd, relSd, stats, marginal, perUnit, perThousand, ratio, agreeWithin, costOfObserver, verdictE3, trapezoidWh, resolvable } from '../kernel/energy.mjs';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('the counter units, as established on the machine: picowatt-hours in, watt-hours out', () => {
  assert.equal(PWH_TO_WH, 1e-12); assert.equal(WH_TO_J, 3600);
  close(wh(1e12), 1); close(wh(2.5e11), 0.25); close(wh(0), 0);
  assert.equal(wh('1e12'), null); assert.equal(wh(NaN), null); assert.equal(wh(Infinity), null); assert.equal(wh(null), null);
});

test('joules and watts: 100 W for one hour is 100 Wh is 360 kJ', () => {
  close(joules(100), 360000);
  close(watts(100, 3600), 100);
  close(watts(0.5, 60), 30);
  assert.equal(watts(1, 0), null); assert.equal(watts(1, -5), null); assert.equal(watts('x', 10), null); assert.equal(joules('x'), null);
});

test('mean, sd and the spread, ignoring what is not a number', () => {
  close(mean([1, 2, 3]), 2);
  close(mean([1, 'x', 3, null]), 2);
  assert.equal(mean([]), null); assert.equal(mean(null), null); assert.equal(mean(['a']), null);
  close(sd([2, 4, 4, 4, 5, 5, 7, 9]), 2.13808993529939, 1e-12);
  assert.equal(sd([5]), null, 'one reading has no spread');
  assert.equal(sd([]), null);
  close(sd([3, 3, 3]), 0);
  close(relSd([10, 10, 10]), 0);
  assert.equal(relSd([0, 0]), null, 'no mean to divide by');
  const s = stats([1, 2, 3, 4, 5]);
  assert.equal(s.n, 5); close(s.mean, 3); assert.equal(s.min, 1); assert.equal(s.max, 5);
  assert.equal(stats([]), null); assert.equal(stats(null), null);
});

test('the work alone: the setup comes off, and a negative difference is named as noise, never banked as a gain', () => {
  const m = marginal(10, 4);
  close(m.wh, 6); close(m.raw, 6); assert.equal(m.clamped, false);
  const n = marginal(4, 10);
  assert.equal(n.wh, 0, 'impossible work reads as zero');
  close(n.raw, -6, 1e-12);
  assert.equal(n.clamped, true, 'and says so');
  assert.equal(marginal(NaN, 1), null); assert.equal(marginal(1, 'x'), null);
});

test('per unit and per thousand units of work', () => {
  close(perUnit(0.5, 100), 0.005);
  close(perThousand(0.5, 100), 5);
  close(perThousand(0.0494, 116), 0.4258620689655172, 1e-12);
  assert.equal(perUnit(1, 0), null); assert.equal(perUnit(1, -3), null); assert.equal(perThousand('x', 10), null);
});

test('ratio refuses to divide by nothing', () => {
  close(ratio(10, 4), 2.5);
  assert.equal(ratio(1, 0), null); assert.equal(ratio(1, NaN), null); assert.equal(ratio('x', 1), null);
});

test('E1: two readings of the same electricity, and the tolerance sealed before the run', () => {
  const a = agreeWithin(15.056, 14.977, 5);
  assert.equal(a.agree, true); assert.ok(a.diffPct < 1);
  assert.equal(agreeWithin(100, 50, 5).agree, false);
  close(agreeWithin(100, 50, 5).diffPct, 50);
  assert.equal(agreeWithin(10, 10.5, 5).agree, true);
  assert.equal(agreeWithin(10, 11, 5).agree, false, 'ten percent apart fails a five percent bar');
  assert.equal(agreeWithin(0, 0, 5).agree, true);
  assert.equal(agreeWithin('x', 1, 5), null);
});

test('E3: what the ninth node costs and what it returns', () => {
  const withO = { whPerThousand: 0.4, wirePerQuestion: 8, recall: 0.96 };
  const without = { whPerThousand: 0.6, wirePerQuestion: 72, recall: 0.95 };
  const o = costOfObserver(withO, without);
  close(o.energyRatio, 1.5); close(o.wireRatio, 9);
  close(o.recallDelta, 0.01, 1e-12);
  close(o.energyDeltaWhPerThousand, -0.2, 1e-12);
  const tol = { maxRecallLossPoints: 1, requireFewerMessages: true, requireNoMoreEnergy: true };
  const v = verdictE3(o, tol);
  assert.equal(v.pass, true); assert.equal(v.fewerMessages, true); assert.equal(v.noMoreEnergy, true);
  // a centre that spends MORE than the ring it replaces fails, however good its recall
  const dear = verdictE3(costOfObserver({ whPerThousand: 0.9, wirePerQuestion: 8, recall: 0.99 }, without), tol);
  assert.equal(dear.noMoreEnergy, false); assert.equal(dear.pass, false);
  // a centre that loses more than a point of recall fails
  const worse = verdictE3(costOfObserver({ whPerThousand: 0.1, wirePerQuestion: 8, recall: 0.90 }, without), tol);
  assert.equal(worse.lostTooMuch, true); assert.equal(worse.pass, false);
  assert.equal(costOfObserver(null, without), null); assert.equal(verdictE3(null, tol), null); assert.equal(verdictE3(o, null), null);
});

test('the power trace integrates by trapezoid, and refuses a trace that runs backwards', () => {
  close(trapezoidWh([[0, 100], [3600, 100]]), 100);
  close(trapezoidWh([[0, 0], [3600, 100]]), 50, 1e-9);
  close(trapezoidWh([[0, 90], [1800, 90], [3600, 90]]), 90, 1e-9);
  assert.equal(trapezoidWh([[0, 100]]), null, 'one sample is no trace');
  assert.equal(trapezoidWh([[3600, 100], [0, 100]]), null, 'time must not run backwards');
  assert.equal(trapezoidWh([1, 2]), null); assert.equal(trapezoidWh(null), null);
  assert.equal(trapezoidWh([[0, 'x'], [10, 5]]), null);
});

test('resolvable: a gap is told apart on the standard error of the difference, not on the sum of the spreads', () => {
  // the real case: the centre against the ring, three repeats each
  const r = resolvable(0.2821, 0.0689, 3, 0.4367, 0.0896, 3);
  assert.equal(r.resolvable, true);
  assert.ok(r.sigmas > 2.3 && r.sigmas < 2.5, `expected about 2.37 standard errors, got ${r.sigmas}`);
  close(r.gap, 0.1546, 1e-4);
  // the sealed run's own figures: the same gap, but spreads three times wider, is not told apart
  const n = resolvable(0.8242, 0.2680, 5, 0.7310, 0.6018, 5);
  assert.equal(n.resolvable, false);
  assert.ok(n.sigmas < 1);
  // two readings that are plainly apart
  assert.equal(resolvable(10, 0.1, 5, 20, 0.1, 5).resolvable, true);
  // the same figure twice is never told apart
  assert.equal(resolvable(5, 1, 5, 5, 1, 5).resolvable, false);
  assert.equal(resolvable(5, 1, 5, 5, 1, 5).sigmas, 0);
  // no spread at all: any gap is a gap, no gap is none
  assert.equal(resolvable(5, 0, 5, 6, 0, 5).sigmas, Infinity);
  assert.equal(resolvable(5, 0, 5, 5, 0, 5).resolvable, false);
  // more repeats of the same spread resolve a gap the smaller sample cannot
  assert.ok(resolvable(1, 0.5, 100, 1.2, 0.5, 100).sigmas > resolvable(1, 0.5, 3, 1.2, 0.5, 3).sigmas);
  assert.equal(resolvable(1, 1, 1, 2, 1, 5), null, 'one reading has no standard error');
  assert.equal(resolvable(1, -1, 5, 2, 1, 5), null); assert.equal(resolvable('x', 1, 5, 2, 1, 5), null);
});

test('the bars sit exactly where they were sealed, not a hair either side', () => {
  // E1: a reading exactly on the 5% bar agrees. The bar is "within 5%", not "under 5%".
  const onBar = agreeWithin(100, 95, 5);
  close(onBar.diffPct, 5);
  assert.equal(onBar.agree, true, 'exactly on the bar is inside it');
  assert.equal(agreeWithin(100, 94, 5).agree, false, 'a hair past it is not');
  assert.equal(agreeWithin(1, 'x', 5), null, 'one unreadable figure is no comparison');
  assert.equal(agreeWithin('x', 1, 5), null);
  assert.equal(agreeWithin(1, 2, 'x'), null);

  // E3: a centre that spends exactly what the ring spends has not spent more
  const tol = { maxRecallLossPoints: 1, requireFewerMessages: true, requireNoMoreEnergy: true };
  assert.equal(verdictE3({ energyRatio: 1, wireRatio: 9, recallDelta: 0 }, tol).noMoreEnergy, true, 'exactly level is not more');
  assert.equal(verdictE3({ energyRatio: 0.999, wireRatio: 9, recallDelta: 0 }, tol).noMoreEnergy, false);
  // and a wire that is exactly level is not fewer messages
  assert.equal(verdictE3({ energyRatio: 2, wireRatio: 1, recallDelta: 0 }, tol).fewerMessages, false, 'the same wire is not less wire');
  assert.equal(verdictE3({ energyRatio: 2, wireRatio: 1.0001, recallDelta: 0 }, tol).fewerMessages, true);
  // losing exactly the one point the bar allows is allowed; a hair more is not
  assert.equal(verdictE3({ energyRatio: 2, wireRatio: 9, recallDelta: -0.01 }, tol).lostTooMuch, false, 'exactly one point is the bar, not past it');
  assert.equal(verdictE3({ energyRatio: 2, wireRatio: 9, recallDelta: -0.0101 }, tol).lostTooMuch, true);
  assert.equal(verdictE3({ energyRatio: 2, wireRatio: 9, recallDelta: 'x' }, tol).lostTooMuch, false);
});

test('two readings, exactly two: the spread is defined there and the gap is measurable there', () => {
  // sd needs two readings, and two is enough
  const two = sd([1, 3]);
  assert.notEqual(two, null, 'two readings have a spread');
  close(two, Math.SQRT2, 1e-12);
  assert.equal(sd([7]), null);
  // resolvable needs two repeats a side, and two is enough; a gap of exactly two standard errors resolves
  const exactly2 = resolvable(0, 1, 2, 2, 1, 2);
  assert.notEqual(exactly2, null, 'two repeats a side is enough to tell a gap apart');
  close(exactly2.sigmas, 2, 1e-12);
  assert.equal(exactly2.resolvable, true, 'exactly two standard errors resolves');
  close(resolvable(0, 1, 2, 1.9, 1, 2).sigmas, 1.9, 1e-12);
  assert.equal(resolvable(0, 1, 2, 1.9, 1, 2).resolvable, false);
  assert.equal(resolvable(0, 1, 1, 2, 1, 2), null, 'one repeat has no standard error');
  assert.equal(resolvable(0, 1, 2, 2, 1, 1), null);
  // no spread at all: a gap is infinitely clear, and no gap is no gap
  assert.equal(resolvable(5, 0, 2, 6, 0, 2).sigmas, Infinity);
  const nothing = resolvable(5, 0, 2, 5, 0, 2);
  assert.equal(nothing.sigmas, 0, 'the same figure twice is zero standard errors apart, not infinitely many');
  assert.equal(nothing.resolvable, false);
});

test('relSd: a mean of zero has nothing to be a percentage of, and a real mean does', () => {
  assert.equal(relSd([-1, 1]), null, 'a mean of zero cannot carry a percentage');
  assert.equal(relSd([0, 0, 0]), null);
  const flat = relSd([10, 10, 10]);
  assert.notEqual(flat, null, 'a real mean with no spread is zero percent, not nothing');
  assert.equal(flat, 0);
  const real = relSd([9, 10, 11]);
  assert.notEqual(real, null);
  assert.ok(real > 9 && real < 11);
  assert.equal(relSd([5]), null, 'one reading has no spread to report');
});

test('the work alone: spending exactly what the setup spent is zero work, not impossible work', () => {
  const level = marginal(5, 5);
  assert.equal(level.wh, 0);
  assert.equal(level.raw, 0);
  assert.equal(level.clamped, false, 'level is not an overshoot');
  assert.equal(marginal(5, 5.0001).clamped, true);
});

test('costOfObserver reports nothing rather than half a figure when half a figure is all there is', () => {
  const full = { whPerThousand: 0.4, wirePerQuestion: 8, recall: 0.96 };
  const noRecall = { whPerThousand: 0.6, wirePerQuestion: 72, recall: null };
  assert.equal(costOfObserver(full, noRecall).recallDelta, null, 'one recall missing means no recall difference');
  assert.equal(costOfObserver({ ...full, recall: 'x' }, { ...noRecall, recall: 0.9 }).recallDelta, null);
  const noEnergy = { whPerThousand: null, wirePerQuestion: 72, recall: 0.95 };
  assert.equal(costOfObserver(full, noEnergy).energyDeltaWhPerThousand, null, 'one energy figure missing means no difference');
  assert.equal(costOfObserver({ ...full, whPerThousand: null }, noEnergy).energyDeltaWhPerThousand, null);
  assert.equal(costOfObserver(full, noEnergy).energyRatio, null);
});

test('the power trace: a sample that does not move in time is no span, and a trace must be a list of pairs', () => {
  // two samples at the same instant span no time and so carry no energy - they are not an error
  const standstill = trapezoidWh([[5, 10], [5, 20]]);
  assert.notEqual(standstill, null, 'the same instant twice is not a backwards trace');
  assert.equal(standstill, 0);
  assert.equal(trapezoidWh([[5, 10], [4.999, 20]]), null, 'but time running backwards is');
  // anything that is not a pair is refused, even when it would destructure into numbers
  assert.equal(trapezoidWh([[0, 0], new Float64Array([3600, 100])]), null, 'a list of pairs means pairs');
  assert.equal(trapezoidWh([new Float64Array([0, 0]), [3600, 100]]), null);
  assert.equal(trapezoidWh([[0, 0], new Set([3600, 100])]), null);
});
