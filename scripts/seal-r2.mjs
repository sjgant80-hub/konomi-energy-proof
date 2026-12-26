import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
const ROOT = join(import.meta.dirname, '..');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const walk = (d, out = []) => { for (const e of readdirSync(d)) { const p = join(d, e); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; };
const pin = {};
for (const dir of ['kernel', 'scripts']) for (const f of walk(join(ROOT, dir))) {
  if (/\.tmp\./.test(f)) continue;
  pin[relative(ROOT, f).replace(/\\/g, '/')] = { sha256: sha(readFileSync(f)), bytes: statSync(f).size };
}
pin['CLAIMS-r2.md'] = { sha256: sha(readFileSync(join(ROOT, 'CLAIMS-r2.md'))), bytes: statSync(join(ROOT, 'CLAIMS-r2.md')).size };
const seal = {
  v: 'konomi-energy-proof/seal-2', round: 2, substrate: 'topology', sealedAt: new Date().toISOString(),
  claims: ['F1', 'F2', 'F3', 'F4', 'F5'],
  prediction: { statement: 'energy per unit of work falls as the mesh is folded deeper, at a constant ratio near 0.618',
    target: 0.618, tolerance: 0.12, window: [0.498, 0.738],
    preRegistered: true, allowedToFail: true, fittedAfterwards: false },
  ladder: { depths: [0, 1, 2, 3], leaves: [8, 72, 648, 5832], branch: 9,
    repliesPerQuestion: [9, 18, 27, 36], routed: true, broadcast: false },
  workload: { bins: ['seal', 'dev'], trainedOn: 'neither', notes: 10038, questions: 120,
    corpusSeed: 11, quizSeed: 7, perKind: 20, holdEvery: 3, pqK: 128, pqIters: 8, routerSample: 48,
    unit: 'one grounded answer', headline: 'watt-hours per 1,000 grounded answers at each fold depth' },
  tolerances: { F1_everyStepBelow: 1, F2_target: 0.618, F2_tolerance: 0.12, F3_maxRecallDropPoints: 5 },
  instrument: { source: 'Intel RAPL via the Windows Energy Metering Interface, read in-process at phase boundaries',
    knownLimit: 'the package sits at its sustained 15 W limit: twelve verified busy processes move it less than 0.2 W, so energy over a phase is its duration times a nearly constant draw',
    measuredIdleW: 15.10, measuredTwelveProcessW: 14.97 },
  baselineCarriedForward: { round: 1, sovereignWhPerThousand: 0.8242, rentedWhPerThousand: 2.7844, times: 3.38 },
  code: pin,
};
writeFileSync(join(ROOT, 'SEAL-r2.json'), JSON.stringify(seal, null, 1));
console.log(`round 2 sealed · ${Object.keys(pin).length} files pinned · prediction ${seal.prediction.target} ±${seal.prediction.tolerance} · ${seal.sealedAt}`);
