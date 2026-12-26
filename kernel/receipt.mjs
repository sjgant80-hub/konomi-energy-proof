// receipt.mjs — the energy-per-result receipt: the shape in which a measured energy figure enters the estate and
// stays there. The point of a receipt is that a later run can be held to it: the figure becomes a standing
// measurement the estate re-runs, not a number somebody published once.
//
// The seal is a SHA-256 over the fields that can change a result. It proves the figure was not edited after it was
// measured; it does not prove the figure is true. That is what the sealed run, the counters and the gate are for.
//
// Pure and total: a bad input yields null, never an exception.

const FIELDS = ['build', 'round', 'workload', 'unit', 'units', 'whPerThousand', 'sdWhPerThousand', 'repeats',
  'instrument', 'corpusSha256', 'recall', 'excluded'];

/** canonical(body) → the exact text the seal is taken over: the sealed fields, in order, nothing else */
export function canonical(body) {
  if (!body || typeof body !== 'object') return null;
  const parts = [];
  for (const k of FIELDS) {
    const v = body[k];
    if (v === undefined || v === null) { parts.push(`${k}=`); continue; }
    parts.push(`${k}=${Array.isArray(v) ? v.join('|') : typeof v === 'number' ? v.toPrecision(12) : String(v)}`);
  }
  return parts.join('\n');
}

/** make(body, sha256) → the receipt with its seal. `sha256` is the hashing function, passed in so this kernel
 *  stays pure and testable. */
export function make(body, sha256) {
  const text = canonical(body);
  if (text === null || typeof sha256 !== 'function') return null;
  let seal;
  try { seal = sha256(text); } catch { return null; }
  if (typeof seal !== 'string' || !seal) return null;
  return { v: 'konomi-energy-proof/receipt-1', ...Object.fromEntries(FIELDS.map((k) => [k, body[k] ?? null])), seal };
}

/** verify(receipt, sha256) → whether the receipt still describes what it was sealed over */
export function verify(receipt, sha256) {
  if (!receipt || typeof receipt !== 'object' || typeof sha256 !== 'function') return null;
  const text = canonical(receipt);
  if (text === null) return null;
  let seal;
  try { seal = sha256(text); } catch { return null; }
  return { ok: seal === receipt.seal, expected: receipt.seal ?? null, found: seal };
}

/** regressed(current, baseline, marginPct) → has a later run got worse than the receipt it must not regress past?
 *  A build that answers the same questions for more electricity than last time has regressed. */
export function regressed(current, baseline, marginPct = 10) {
  if (!Number.isFinite(current) || !Number.isFinite(baseline) || baseline <= 0 || !Number.isFinite(marginPct)) return null;
  const allowed = baseline * (1 + marginPct / 100);
  return { regressed: current > allowed, current, baseline, allowed, overByPct: 100 * (current - baseline) / baseline };
}

/** cheaperPath(candidates) → of the measured paths to the same answer, the one that spends least, and what the
 *  others cost against it. The estate's rule is lowest energy cost wins; this is how a build is held to it. */
export function cheaperPath(candidates) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  const ok = candidates.filter((c) => c && typeof c.name === 'string' && Number.isFinite(c.whPerThousand) && c.whPerThousand >= 0);
  if (!ok.length) return null;
  const best = ok.reduce((a, b) => (b.whPerThousand < a.whPerThousand ? b : a));
  return { best: best.name, bestWhPerThousand: best.whPerThousand,
    others: ok.filter((c) => c.name !== best.name)
      .map((c) => ({ name: c.name, whPerThousand: c.whPerThousand,
        timesDearer: best.whPerThousand > 0 ? c.whPerThousand / best.whPerThousand : null,
        recall: Number.isFinite(c.recall) ? c.recall : null }))
      .sort((a, b) => (b.timesDearer ?? 0) - (a.timesDearer ?? 0)) };
}
