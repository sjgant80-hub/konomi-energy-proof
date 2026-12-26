// seal.mjs — freeze the claims, the workload and the code before the first measured run.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
const ROOT = join(import.meta.dirname, '..');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const walk = (d, out = []) => { for (const e of readdirSync(d)) { const p = join(d, e); const s = statSync(p); if (s.isDirectory()) walk(p, out); else out.push(p); } return out; };
const pin = {};
for (const dir of ['kernel', 'scripts']) for (const f of walk(join(ROOT, dir))) {
  if (/\.tmp\./.test(f)) continue;
  pin[relative(ROOT, f).replace(/\\/g, '/')] = { sha256: sha(readFileSync(f)), bytes: statSync(f).size };
}
pin['CLAIMS.md'] = { sha256: sha(readFileSync(join(ROOT, 'CLAIMS.md'))), bytes: statSync(join(ROOT, 'CLAIMS.md')).size };
const seal = {
  v: 'konomi-energy-proof/seal-1', round: 1, firstRound: true, substrate: 'inputs',
  sealedAt: new Date().toISOString(),
  claims: ['E1', 'E2', 'E3', 'E4', 'E5', 'E6'],
  workload: { bin: 'seal', books: 6, perBook: 140, minParas: 100, corpusSeed: 11, quizSeed: 7, perKind: 20,
    holdEvery: 3, pqK: 128, pqIters: 8, rerank: 64, vertices: 8, omega: 1, rounds: 3,
    modes: ['omega', 'ring', 'alone', 'single'], repeats: 5, setupRuns: 5,
    unit: 'one grounded answer', headline: 'watt-hours per 1,000 grounded answers' },
  instrument: { source: 'Intel RAPL via Windows Energy Metering Interface',
    counter: '\\Energy Meter(RAPL_Package0_PKG)\\Energy', energyUnit: 'pWh', powerUnit: 'mW', timeUnit: 'ms',
    unitsEstablishedBy: 'scripts/calibrate.ps1 on this machine, cross-checked against the independent Power counter',
    cpu: '12th Gen Intel Core i7-1255U', domainsUnsupported: ['RAPL_Package0_DRAM'] },
  tolerances: { E1_counterAgreementPct: 5, E2_maxRelStdDevPct: 15, E3_maxRecallLossPoints: 1,
    E3_requireFewerMessages: true, E3_requireNoMoreEnergy: true, E5_maxGapToUndividedPoints: 1,
    E6_everyNumberFromData: true },
  code: pin,
};
writeFileSync(join(ROOT, 'SEAL.json'), JSON.stringify(seal, null, 1));
console.log('sealed', Object.keys(pin).length, 'files ·', seal.sealedAt);
