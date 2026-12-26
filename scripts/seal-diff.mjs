// seal-diff.mjs — what changed after the seal, and why. The seal fixes the claims, the workload and the code before
// the first measured run. Writing the analysis and the page afterwards is expected; changing a kernel afterwards is
// not, and anything that did change is listed here by name rather than quietly re-sealed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const seal = JSON.parse(readFileSync(join(ROOT, 'SEAL.json'), 'utf8'));
const sealR2 = JSON.parse(readFileSync(join(ROOT, 'SEAL-r2.json'), 'utf8'));

// why each file that changed after the seal changed. A kernel change needs a reason; the harness and the page do not,
// because writing them is what happens after a run.
const REASONS = {
  'scripts/run-cube.mjs': 'the default path to the public-domain book texts was changed from a folder on the machine that ran this to a plain ./books beside the repository, so the private folder name does not sit in a public file and a stranger can point it at their own copy. The corpus is unchanged: re-running the export after the change gave the same SHA-256, ece88f535f14e667.',
  'scripts/vertex.mjs': 'no change of behaviour: the same scrub of the private folder name from a default path.',
  'scripts/run-cube-procs.mjs': 'a --repeat flag was added after the measured run so the same sealed corpus and questions could be put through the cube eight times over for a SECONDARY measurement. It adds no question and changes no answer: with --repeat 1, which is the default and what the sealed run used, the runner behaves exactly as sealed.',
  'kernel/fold.mjs': 'TWO functions added after the numbers were seen, in answer to a challenge that the depth curve had been divided by the wrong quantity: fairness(), which reads how many of a depth\'s leaves actually hold corpus, and rulers(), which reads the ONE measured curve against every denominator it could be divided by. Neither re-runs anything and neither touches leaves, nodes, path, leafOf, descend, ratios or verdict, so no sealed figure and no sealed verdict moves. They were added so the refutation could be shown to survive the choice of ruler instead of resting on it. Mutation-gated, 70 of 70 before and after.',
  'kernel/energy.mjs': 'ONE function added after the measured run: resolvable(), which judges whether two measured figures are far enough apart to be told apart, on the standard error of their difference. It reads measurements; it produces none, and no measured number in this build depends on it. It was added because the sealed run could not say whether the ninth node and the ring differ on electricity, and saying "cannot tell" honestly needs a statistic.',
};
const HARNESS = /^(scripts\/|page\/)/;

const changed = [], added = [], same = [];
for (const [rel, pin] of Object.entries(seal.code)) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) { changed.push({ file: rel, state: 'removed', reason: REASONS[rel] || null }); continue; }
  const now = sha(readFileSync(p));
  if (now === pin.sha256) { same.push(rel); continue; }
  changed.push({ file: rel, state: 'changed', sealed: pin.sha256, now,
    kernel: rel.startsWith('kernel/'), harness: HARNESS.test(rel),
    reason: REASONS[rel] || (HARNESS.test(rel) ? 'the measuring harness and the page: written and corrected after the run, which is what they are for. They produce no claim of their own; every figure they show is re-derived in the browser from the recorded files.' : null) });
}
// Files that are gated now but were not in the seal at all: written after it. Named here rather than left for a
// reader to notice. Each says what it does and whether any measured number depends on it.
const GATED_NOW = ['kernel/cube.mjs', 'kernel/energy.mjs', 'kernel/receipt.mjs'];
const notSealed = GATED_NOW.filter((f) => !seal.code[f]).map((f) => ({ file: f, sha256: sha(readFileSync(join(ROOT, f))),
  note: f === 'kernel/energy.mjs'
    ? 'written after the seal and before the measured run. It is arithmetic over readings - watt-hours from the counter, means, spreads, ratios - and produces no reading of its own. Its tests are in test/energy.test.mjs and it is mutation-gated.'
    : 'written after the seal and before the measured run. It seals a measured figure into a receipt so a later run can be held to it. It touches no measurement. Mutation-gated.' }));

// Changes made AFTER the numbers were seen. This is the list that matters most, so it is kept apart and each entry
// says which way it moved a verdict.
const afterTheNumbers = [
  { what: 'the E3 verdict was reading the wrong tolerance keys',
    detail: 'verdictE3 reads maxRecallLossPoints / requireFewerMessages / requireNoMoreEnergy, but SEAL.json names them E3_maxRecallLossPoints and so on. Unmapped, every bar read as undefined and the verdict came back a PASS it had not earned.',
    effect: 'STRICTER. Fixed, E3 is red: the centre did not meet the sealed energy bar. A false green was removed, not added.' },
  { what: 'the test for whether two figures can be told apart',
    detail: 'first written as "is the gap wider than the two spreads added together", which is far too strict; replaced with the standard error of the difference of the means, which is the right statistic.',
    effect: 'NEITHER WAY on the sealed verdict. E3 is red under both. It changed a diagnostic beside the verdict, not the verdict: on the sealed run the gap is 0.32 standard errors, unresolvable under either test.' },
  { what: 'claim E1 was measured a second time, as it was written',
    detail: 'the matrix recorded the power counter only at each run\'s END - an endpoint sample against an interval mean. The claim says "over the same interval". scripts/e1-counters.ps1 measures both as interval means over the same window, idle and loaded. The 5% bar was not touched.',
    effect: 'The bar stayed where it was sealed. The endpoint comparison (5.46% mean) is published beside the correct one (2.92% mean) rather than dropped.' },
  { what: 'the depth curve was read against every denominator, not only the sealed one',
    detail: 'a challenge held that dividing by answers was the wrong ruler, because a question costs 9 replies at depth 0 and 36 at depth 3, and that per reply the curve is flat. The arithmetic is right. The reading is not: the figure was always per 1,000 ANSWERED QUESTIONS - the same 120 questions over the same 10,038 notes at every depth - so the delivered task is held fixed and the extra replies are cost, not work. The sealed ruler was kept and all three published: per answer 1.5533, per reply 0.9892, per leaf 0.1726.',
    effect: 'NEITHER WAY, and the result is stronger for it. The window sealed first was 0.498 to 0.738; no ruler lands inside it, and none does on the fully-populated depths alone either. The refutation does not depend on the choice of ruler.' },
  { what: 'depth 3 was found to be unfair ground, and is now named as such',
    detail: 'the same challenge pointed at a number already in data/fold.json: at depth 3 only 4,791 of 5,832 leaves hold any corpus, 1.72 notes each, so that depth is partly measuring the cost of addressing empty air. fairness() now reads the share for every depth and the fully-populated depths are reported on their own.',
    effect: 'STRICTER, and the refutation survives it. Depths 0, 1 and 2 are fully populated, 1.000 each. On those alone the steps are 1.6362 and 1.4202, a mean of 1.5282 - still far above the window. The prediction fails on perfectly fair ground.' },
  { what: 'a longer secondary measurement was run',
    detail: 'a --repeat flag was added to the runner so the same sealed corpus and the same sealed questions could be put through the cube eight times over, making the work phase long against the setup.',
    effect: 'It is a SECONDARY figure and is labelled so everywhere. The sealed primary figure and every sealed verdict stand unchanged, E2 and E3 red included.' },
];

// ---- the round-2 seal, diffed the same way ---------------------------------------------------------------------
const r2changed = [], r2same = [];
for (const [rel, pin] of Object.entries(sealR2.code)) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) { r2changed.push({ file: rel, state: 'removed', reason: REASONS[rel] || null }); continue; }
  const now = sha(readFileSync(p));
  if (now === pin.sha256) { r2same.push(rel); continue; }
  r2changed.push({ file: rel, state: 'changed', sealed: pin.sha256, now,
    kernel: rel.startsWith('kernel/'), harness: HARNESS.test(rel),
    reason: REASONS[rel] || (HARNESS.test(rel) ? 'the measuring harness and the page: written and corrected after the run, which is what they are for. They produce no claim of their own; every figure they show is re-derived in the browser from the recorded files.' : null) });
}
const r2 = { sealedAt: sealR2.sealedAt, unchanged: r2same.length, changedCount: r2changed.length,
  kernelsChanged: r2changed.filter((c) => c.kernel).map((c) => c.file), changed: r2changed };

const out = {
  v: 'konomi-energy-proof/seal-diff-1', at: new Date().toISOString(), sealedAt: seal.sealedAt, r2,
  unchanged: same.length, changedCount: changed.length,
  kernelsChanged: changed.filter((c) => c.kernel).map((c) => c.file),
  changed, gatedButNotSealed: notSealed, afterTheNumbers,
  statement: 'The claims, the tolerances, the corpus, the quiz and the cube topology are exactly as sealed, in both rounds. No bar was moved after a number was seen: the one verdict that changed after the numbers were seen went from a false pass to a red, and the one ruler that was challenged was kept and published beside the two it was challenged with.',
};
writeFileSync(join(ROOT, 'data', 'seal-diff.json'), JSON.stringify(out, null, 1));
console.log(`after seal r1: ${same.length} files unchanged, ${changed.length} changed`);
console.log(`after seal r2: ${r2same.length} files unchanged, ${r2changed.length} changed`);
for (const c of r2changed) console.log(`  ${c.kernel ? 'KERNEL ' : '       '}${c.file}${c.reason ? '' : '  <-- NO REASON GIVEN'}`);
for (const c of changed) console.log(`  ${c.kernel ? 'KERNEL ' : '       '}${c.file}${c.reason ? '' : '  <-- NO REASON GIVEN'}`);
for (const f of notSealed) console.log(`  NOT SEALED  ${f.file}  (written after the seal, before the run)`);
console.log(`changes after the numbers were seen: ${afterTheNumbers.length} — see data/seal-diff.json`);
for (const a of afterTheNumbers) console.log(`  · ${a.what} → ${a.effect.split('.')[0]}`);
const unexplained = [...changed, ...r2changed].filter((c) => !c.reason);
if (unexplained.length) { console.error('every change after the seal needs a written reason'); process.exit(1); }
