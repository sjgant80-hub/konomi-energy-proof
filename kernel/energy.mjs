// energy.mjs — turning the counters' raw readings into the figures that get published.
//
// Everything here is arithmetic over measured numbers. It invents nothing: given no reading it returns null,
// never a guess. The published figure is energy per unit of work with the setup's energy taken off, because the
// cost of standing a mesh up is not a cost of answering a question.
//
// Pure and total: a bad input yields null, never an exception.

export const PWH_TO_WH = 1e-12;
export const WH_TO_J = 3600;

/** wh(pwh) → watt-hours from the counter's picowatt-hours */
export function wh(pwh) {
  if (!Number.isFinite(pwh)) return null;
  return pwh * PWH_TO_WH;
}

/** joules(whVal) → the same energy in joules */
export function joules(whVal) {
  if (!Number.isFinite(whVal)) return null;
  return whVal * WH_TO_J;
}

/** watts(whVal, seconds) → the mean power that energy over that time */
export function watts(whVal, seconds) {
  if (!Number.isFinite(whVal) || !Number.isFinite(seconds) || seconds <= 0) return null;
  return whVal * WH_TO_J / seconds;
}

const nums = (xs) => (Array.isArray(xs) ? xs.filter((x) => Number.isFinite(x)) : []);

/** mean(xs) → the mean of the finite numbers, or null when there are none */
export function mean(xs) {
  const a = nums(xs);
  if (!a.length) return null;
  return a.reduce((s, x) => s + x, 0) / a.length;
}

/** sd(xs) → the sample standard deviation (n-1), or null below two readings */
export function sd(xs) {
  const a = nums(xs);
  if (a.length < 2) return null;
  const m = a.reduce((s, x) => s + x, 0) / a.length;
  return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1));
}

/** relSd(xs) → the standard deviation as a percentage of the mean */
export function relSd(xs) {
  const m = mean(xs), s = sd(xs);
  if (m === null || s === null || m === 0) return null;
  return 100 * s / Math.abs(m);
}

/** stats(xs) → { n, mean, sd, relSdPct, min, max } over the finite readings */
export function stats(xs) {
  const a = nums(xs);
  if (!a.length) return null;
  return { n: a.length, mean: mean(a), sd: sd(a), relSdPct: relSd(a), min: Math.min(...a), max: Math.max(...a) };
}

/** marginal(full, setup) → the energy of the work alone. Negative is impossible work, so it is reported as 0
 *  with the overshoot named, never hidden: a run whose setup read higher than its full run is noise, not a gain. */
export function marginal(full, setup) {
  if (!Number.isFinite(full) || !Number.isFinite(setup)) return null;
  const d = full - setup;
  return { wh: Math.max(0, d), raw: d, clamped: d < 0 };
}

/** perUnit(whVal, units) → energy for one unit of work */
export function perUnit(whVal, units) {
  if (!Number.isFinite(whVal) || !Number.isFinite(units) || units <= 0) return null;
  return whVal / units;
}

/** perThousand(whVal, units) → energy per 1,000 units of work, the headline shape */
export function perThousand(whVal, units) {
  const p = perUnit(whVal, units);
  return p === null ? null : p * 1000;
}

/** ratio(a, b) → a / b, or null when b cannot divide */
export function ratio(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return a / b;
}

/** agreeWithin(a, b, pct) → whether two readings of the same electricity agree inside a tolerance (E1) */
export function agreeWithin(a, b, pct) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(pct)) return null;
  const big = Math.max(Math.abs(a), Math.abs(b));
  if (big === 0) return { agree: true, diffPct: 0 };
  const diffPct = 100 * Math.abs(a - b) / big;
  return { agree: diffPct <= pct, diffPct };
}

/** costOfObserver(withOmega, withoutOmega) → what the ninth node costs and what it returns (E3).
 *  energyRatio above 1 means the centre spends less than the ring it replaces; wireRatio above 1 means it puts
 *  fewer messages on the wire; recallDelta above 0 means it answers right more often. */
export function costOfObserver(withOmega, withoutOmega) {
  if (!withOmega || !withoutOmega) return null;
  const e = ratio(withoutOmega.whPerThousand, withOmega.whPerThousand);
  const w = ratio(withoutOmega.wirePerQuestion, withOmega.wirePerQuestion);
  const rd = Number.isFinite(withOmega.recall) && Number.isFinite(withoutOmega.recall)
    ? withOmega.recall - withoutOmega.recall : null;
  return { energyRatio: e, wireRatio: w, recallDelta: rd,
    energyDeltaWhPerThousand: Number.isFinite(withOmega.whPerThousand) && Number.isFinite(withoutOmega.whPerThousand)
      ? withOmega.whPerThousand - withoutOmega.whPerThousand : null };
}

/** verdictE3(obs, tol) → whether the ninth node earned its keep against the bar sealed before the run */
export function verdictE3(obs, tol) {
  if (!obs || !tol) return null;
  const lostTooMuch = Number.isFinite(obs.recallDelta) && obs.recallDelta < -(tol.maxRecallLossPoints / 100);
  const fewerMessages = Number.isFinite(obs.wireRatio) && obs.wireRatio > 1;
  const noMoreEnergy = Number.isFinite(obs.energyRatio) && obs.energyRatio >= 1;
  const pass = !lostTooMuch && (!tol.requireFewerMessages || fewerMessages) && (!tol.requireNoMoreEnergy || noMoreEnergy);
  return { pass, lostTooMuch, fewerMessages, noMoreEnergy };
}

/** trapezoidWh(samples) → watt-hours under a power trace of [timeSeconds, watts] pairs */
export function trapezoidWh(samples) {
  if (!Array.isArray(samples) || samples.length < 2) return null;
  let total = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (!Array.isArray(a) || !Array.isArray(b)) return null;
    const [t0, p0] = a, [t1, p1] = b;
    if (![t0, p0, t1, p1].every(Number.isFinite) || t1 < t0) return null;
    total += ((p0 + p1) / 2) * (t1 - t0) / 3600;
  }
  return total;
}

/** resolvable(aMean, aSd, aN, bMean, bSd, bN) → can two measured figures be told apart, or is the gap between them
 *  inside the noise of the readings themselves? The test is on the standard error of the DIFFERENCE of the means,
 *  which is the right statistic: comparing a gap against the sum of the two spreads is far too strict and will call
 *  a real difference unresolvable. `sigmas` is how many standard errors the gap is; about 2 or more is a difference
 *  the readings support. */
export function resolvable(aMean, aSd, aN, bMean, bSd, bN) {
  if (![aMean, aSd, aN, bMean, bSd, bN].every(Number.isFinite)) return null;
  if (aN < 2 || bN < 2 || aSd < 0 || bSd < 0) return null;
  const se = Math.sqrt((aSd * aSd) / aN + (bSd * bSd) / bN);
  const gap = Math.abs(aMean - bMean);
  if (se === 0) return { resolvable: gap > 0, sigmas: gap > 0 ? Infinity : 0, gap, se };
  const sigmas = gap / se;
  return { resolvable: sigmas >= 2, sigmas, gap, se };
}
