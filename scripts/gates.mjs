// gates.mjs (konomi-energy-proof) — run the witness mutation gate on every gated file and record the result in data/gates.json.
//   node scripts/gates.mjs --witness <path to witness.mjs> [--check] [--only <file>]
// --check (CI): every gate must be CLEAN and match the committed counts, or this exits 1. Nothing is exempted:
// a file listed under "nothing to mutate" is listed with its reason, and is never counted as a pass.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

export const GATED = [
  ['kernel/cube.mjs', ['test/cube.test.mjs']],
  ['kernel/energy.mjs', ['test/energy.test.mjs']],
  ['kernel/receipt.mjs', ['test/receipt.test.mjs']],
  ['kernel/fold.mjs', ['test/fold.test.mjs']],
];
export const NOTHING_TO_MUTATE = {
  'vendor/organs/konomi-mesh/**': 'konomi-mesh and the organs it carries, byte for byte: pinned by SHA-256 in vendor/organs/konomi-mesh/SOURCE.json and held by test/organs.test.mjs; each is mutation-gated in its own repository',
  'vendor/house/**': 'the house kit and its ship gate, byte for byte; gated in house-standard',
  'vendor/light/**': 'LIGHT, byte for byte, pinned by SHA-256; gated in konomi-tongue',
  'scripts/*.mjs, scripts/*.ps1, scripts/*.py, page/app.js, page/render.mjs': 'the measuring harness and the page glue: the runners that drive the cube, the meter that reads the counters, the rented-side harness, the analysis and the page build. Not kernels. They are held instead by the sealed run itself (the numbers they produce are re-derived in the browser from the recorded files) and by test/page.test.mjs.',
};

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const witness = opt('--witness'), only = opt('--only'), checkMode = args.includes('--check');
// --list: the gated files as JSON, so CI can gate each in a job of its own (one job for all would run for hours)
if (args.includes('--list')) { console.log(JSON.stringify(GATED.map(([f]) => f))); process.exit(0); }
// --record: the committed record lists exactly the gated files, each CLEAN, and its totals are theirs
if (args.includes('--record')) {
  const g = existsSync('data/gates.json') ? JSON.parse(readFileSync('data/gates.json', 'utf8')) : { files: {} }, rows = Object.values(g.files || {});
  const same = JSON.stringify(Object.keys(g.files || {}).sort()) === JSON.stringify(GATED.map(([f]) => f).sort());
  const ok = same && g.clean === true && rows.every((f) => f.clean === true) && g.total === rows.reduce((a, f) => a + f.total, 0) && g.killed === rows.reduce((a, f) => a + f.killed, 0);
  console.log(ok ? `the gate record lists all ${rows.length} gated files, each CLEAN: ${g.killed}/${g.total}` : 'the gate record is incomplete, not clean, or its totals are not its files\'');
  process.exit(ok ? 0 : 1);
}
if (!witness || !existsSync(witness)) { console.error('usage: node scripts/gates.mjs --witness <witness.mjs> [--check] [--only <file>]'); process.exit(2); }

const committed = existsSync('data/gates.json') ? JSON.parse(readFileSync('data/gates.json', 'utf8')) : { files: {} };
// a file that is no longer gated (renamed or removed) is dropped from the record, never kept as a pass or a fail
const files = Object.fromEntries(Object.entries(committed.files).filter(([f]) => GATED.some(([g]) => g === f)));
let bad = 0;
for (const [file, tests, ms] of GATED) {
  if (only && only !== file) continue;
  // on Linux the test run is wrapped in GNU timeout, which kills the whole process group: a mutant that loops without end leaves its test child alive when only the
  // runner above it is killed, and the child holds the pipe the gate is waiting on
  const wrap = process.platform === 'win32' ? [] : ['timeout', '-s', 'KILL', String(Math.ceil((ms || 120000) * (Number(process.env.WIT_SCALE) || 1) / 1000) + 2)];
  const r = spawnSync(process.execPath, [witness, 'mutate', file, '--cap', '100000', '--timeout', String((ms || 120000) * (Number(process.env.WIT_SCALE) || 1)), '--test', ...wrap, 'node', '--test', ...tests], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const out = r.stdout || '';
  let j = null;
  try { j = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); } catch { j = null; }
  const got = j ? { total: j.total, killed: j.killed, ignored: (j.ignored || []).length, clean: j.clean === true } : { total: 0, killed: 0, ignored: 0, clean: false };
  const was = committed.files[file];
  const drift = checkMode && (!was || was.total !== got.total || was.killed !== got.killed || (was.ignored || 0) !== got.ignored);
  if (!got.clean || drift) bad++;
  console.log(`${got.clean ? 'CLEAN' : 'NOT CLEAN'} ${got.killed}/${got.total}  ${file}${drift ? '  (differs from data/gates.json)' : ''}`);
  if (j && !got.clean) for (const s of j.survived || []) console.log('  survivor: ' + JSON.stringify(s).slice(0, 200));
  files[file] = got;
}
if (!checkMode) {
  const total = Object.values(files).reduce((a, f) => a + f.total, 0), killed = Object.values(files).reduce((a, f) => a + f.killed, 0);
  writeFileSync('data/gates.json', JSON.stringify({ witness: 'v0.6', total, killed, clean: Object.values(files).every((f) => f.clean), files, nothingToMutate: NOTHING_TO_MUTATE }, null, 1) + '\n');
}
process.exit(bad ? 1 : 0);
