// energy-gate.mjs — the standing organ. The measured figure leaves this build as a sealed receipt, and this is what
// holds a later run to it: re-read the measurement, re-seal it, and fail when the same work costs more current than
// the receipt allows. Lowest energy cost wins, mechanically.
//
//   node scripts/energy-gate.mjs --emit                 write data/energy-receipt.json from the recorded run
//   node scripts/energy-gate.mjs --check [--margin 10]  hold the recorded run to the committed receipt
//   node scripts/energy-gate.mjs --paths                rank the measured paths, cheapest first
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RC = await import(pathToFileURL(join(ROOT, 'kernel', 'receipt.mjs')).href);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const RESULT = join(ROOT, 'data', 'result.json');
const RECEIPT = join(ROOT, 'data', 'energy-receipt.json');

if (!existsSync(RESULT)) { console.error('no recorded run: run scripts/analyse.mjs first'); process.exit(2); }
const R = JSON.parse(readFileSync(RESULT, 'utf8'));
const om = R.modes && R.modes.omega;
if (!om) { console.error('the recorded run has no cube result'); process.exit(2); }

const body = {
  build: 'konomi-energy-proof', round: 1,
  workload: 'grounded recall over six sealed public-domain books, nine-node cube',
  unit: 'one grounded answer', units: om.units,
  whPerThousand: om.whPerThousand, sdWhPerThousand: om.whPerThousandSd, repeats: om.repeats,
  instrument: R.instrument.source, corpusSha256: R.E4 && R.E4.corpusSha256 ? R.E4.corpusSha256 : null,
  recall: om.recall, excluded: R.instrument.domainsUnsupported,
};

if (args.includes('--emit')) {
  const r = RC.make(body, sha);
  writeFileSync(RECEIPT, JSON.stringify(r, null, 1));
  console.log(`receipt written · ${r.whPerThousand.toFixed(4)} Wh per 1,000 ${r.unit}s · seal ${r.seal.slice(0, 16)}…`);
  process.exit(0);
}

if (args.includes('--paths')) {
  const cands = [{ name: 'the nine-node cube on your own processor', whPerThousand: om.whPerThousand, recall: om.recall }];
  if (R.modes.ring) cands.push({ name: 'the same eight corners, no centre', whPerThousand: R.modes.ring.whPerThousand, recall: R.modes.ring.recall });
  if (R.modes.single) cands.push({ name: 'the whole corpus on one node', whPerThousand: R.modes.single.whPerThousand, recall: R.modes.single.recall });
  if (R.E4 && R.E4.measured) cands.push({ name: 'a rented datacentre GPU', whPerThousand: R.E4.whPerThousand.mean, recall: R.E4.recall.mean });
  const p = RC.cheaperPath(cands);
  console.log(`cheapest: ${p.best} at ${p.bestWhPerThousand.toFixed(4)} Wh per 1,000 answers`);
  for (const o of p.others) console.log(`  ${o.name}: ${o.whPerThousand.toFixed(4)} Wh/1k — ${o.timesDearer.toFixed(2)}× dearer, ${(o.recall * 100).toFixed(1)}% right`);
  process.exit(0);
}

if (args.includes('--check')) {
  if (!existsSync(RECEIPT)) { console.error('no committed receipt: run --emit first'); process.exit(2); }
  const committed = JSON.parse(readFileSync(RECEIPT, 'utf8'));
  const v = RC.verify(committed, sha);
  if (!v.ok) { console.error(`SEAL BROKEN — the committed receipt was edited after it was sealed`); process.exit(1); }
  const margin = +opt('--margin', '10');
  const reg = RC.regressed(om.whPerThousand, committed.whPerThousand, margin);
  console.log(`seal: intact · committed ${committed.whPerThousand.toFixed(4)} Wh/1k · now ${om.whPerThousand.toFixed(4)} Wh/1k · ${reg.overByPct >= 0 ? '+' : ''}${reg.overByPct.toFixed(1)}% (margin ${margin}%)`);
  if (reg.regressed) { console.error('ENERGY GATE: FAIL — the same work now costs more current than the receipt allows'); process.exit(1); }
  console.log('ENERGY GATE: PASS');
  process.exit(0);
}

console.log('usage: --emit | --check [--margin 10] | --paths');
