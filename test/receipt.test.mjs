import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { canonical, make, verify, regressed, cheaperPath } from '../kernel/receipt.mjs';
const sha = (s) => createHash('sha256').update(s).digest('hex');

const body = () => ({ build: 'konomi-energy-proof', round: 1, workload: 'grounded recall', unit: 'one grounded answer',
  units: 116, whPerThousand: 0.4263, sdWhPerThousand: 0.03, repeats: 5, instrument: 'Intel RAPL via Windows EMI',
  corpusSha256: 'ece88f535f14e667', recall: 0.961, excluded: ['DRAM', 'the screen'] });

test('the seal is taken over the fields that can change a result, in a fixed order', () => {
  const t = canonical(body());
  assert.ok(t.startsWith('build=konomi-energy-proof\nround=1'));
  assert.ok(t.includes('excluded=DRAM|the screen'));
  assert.equal(canonical(body()), canonical(body()), 'the same body gives the same text');
  assert.equal(canonical(null), null); assert.equal(canonical('x'), null);
  const missing = canonical({ build: 'x' });
  assert.ok(missing.includes('recall='), 'an absent field is still named, so it cannot be smuggled in later');
});

test('a receipt verifies, and any edit to a sealed field breaks it', () => {
  const r = make(body(), sha);
  assert.equal(r.v, 'konomi-energy-proof/receipt-1');
  assert.equal(verify(r, sha).ok, true);
  for (const k of ['whPerThousand', 'units', 'recall', 'corpusSha256', 'repeats', 'instrument']) {
    const tampered = { ...r, [k]: typeof r[k] === 'number' ? r[k] * 2 : 'edited' };
    assert.equal(verify(tampered, sha).ok, false, `editing ${k} must break the seal`);
  }
  assert.notEqual(make({ ...body(), whPerThousand: 0.4264 }, sha).seal, r.seal, 'a different number is a different seal');
  assert.equal(make(null, sha), null); assert.equal(make(body(), 'nope'), null);
  assert.equal(verify(null, sha), null); assert.equal(verify(r, null), null);
  assert.equal(make(body(), () => { throw new Error('bad hash'); }), null);
  assert.equal(make(body(), () => ''), null);
});

test('regression: a later run that spends more than the receipt allows is caught', () => {
  const r = regressed(0.50, 0.4263, 10);
  assert.equal(r.regressed, true); assert.ok(r.overByPct > 17 && r.overByPct < 18);
  assert.equal(regressed(0.46, 0.4263, 10).regressed, false, 'inside the margin is not a regression');
  assert.equal(regressed(0.4263, 0.4263, 0).regressed, false, 'the same figure never regresses');
  assert.equal(regressed(0.43, 0.4263, 0).regressed, true, 'with no margin, any rise is a regression');
  assert.equal(regressed(0.1, 0.4263, 10).regressed, false);
  assert.equal(regressed(1, 0, 10), null); assert.equal(regressed(1, -1, 10), null); assert.equal(regressed('x', 1, 10), null);
});

test('lowest energy cost wins: the cheapest measured path, and what the others cost against it', () => {
  const c = cheaperPath([{ name: 'omega', whPerThousand: 0.43, recall: 0.96 },
    { name: 'ring', whPerThousand: 0.59, recall: 0.96 }, { name: 'rented GPU', whPerThousand: 2.78, recall: 0.67 }]);
  assert.equal(c.best, 'omega'); assert.equal(c.bestWhPerThousand, 0.43);
  assert.equal(c.others.length, 2);
  assert.equal(c.others[0].name, 'rented GPU', 'the dearest is named first');
  assert.ok(Math.abs(c.others[0].timesDearer - 2.78 / 0.43) < 1e-9);
  assert.equal(c.others[1].name, 'ring');
  const one = cheaperPath([{ name: 'only', whPerThousand: 1 }]);
  assert.equal(one.best, 'only'); assert.deepEqual(one.others, []);
  assert.equal(cheaperPath([]), null); assert.equal(cheaperPath(null), null);
  assert.equal(cheaperPath([{ name: 'x' }]), null, 'a path with no measured figure is no path');
  assert.equal(cheaperPath([{ whPerThousand: 1 }]), null, 'a path with no name is no path');
  assert.equal(cheaperPath([{ name: 'neg', whPerThousand: -1 }]), null);
});

test('a path that costs nothing is still a path, and nothing cannot be divided into', () => {
  // zero is a measured figure, not a missing one
  const free = cheaperPath([{ name: 'free', whPerThousand: 0 }]);
  assert.notEqual(free, null, 'a measured zero is a path');
  assert.equal(free.best, 'free');
  assert.equal(free.bestWhPerThousand, 0);
  // and when the cheapest path costs nothing, "how many times dearer" has no answer
  const withZero = cheaperPath([{ name: 'free', whPerThousand: 0 }, { name: 'paid', whPerThousand: 5 }]);
  assert.equal(withZero.best, 'free');
  assert.equal(withZero.others[0].timesDearer, null, 'nothing cannot be divided into, so it is not guessed at');
  assert.notEqual(withZero.others[0].timesDearer, Infinity);
  // a tie between two paths keeps the first, so the ranking never flips between runs
  const tie = cheaperPath([{ name: 'first', whPerThousand: 1 }, { name: 'second', whPerThousand: 1 }]);
  assert.equal(tie.best, 'first');
  assert.equal(tie.others[0].name, 'second');
  assert.equal(tie.others[0].timesDearer, 1);
});

test('a field that was never set is named as empty, never as the word undefined', () => {
  const t = canonical({ build: 'x' });
  assert.ok(t.includes('round='), 'an unset field is still named');
  assert.ok(!t.includes('undefined'), 'and is never written as the word undefined');
  assert.ok(!t.includes('null'));
  const withNull = canonical({ build: 'x', round: null, units: 0 });
  assert.ok(withNull.includes('round='));
  assert.ok(withNull.includes('units=0.00000000000'), 'a measured zero is written, not blanked');
  assert.notEqual(canonical({ build: 'x', units: 0 }), canonical({ build: 'x' }), 'a measured zero is not the same as nothing');
});

test('make refuses a body it cannot describe, even when the hashing works perfectly', () => {
  const tolerant = () => 'a-seal-of-sorts';
  assert.equal(make('not a body', tolerant), null, 'a body that cannot be written out is not sealed');
  assert.equal(make(null, tolerant), null);
  assert.equal(make(42, tolerant), null);
  assert.notEqual(make({ build: 'x' }, tolerant), null, 'and a real body is');
});
