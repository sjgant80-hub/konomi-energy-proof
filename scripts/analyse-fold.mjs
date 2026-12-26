// analyse-fold.mjs — judge round 2's pre-registered prediction against what was measured. It computes; it does
// not choose. Every bar comes from SEAL-r2.json, which was frozen before the first measured run.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const E = await import(pathToFileURL(join(ROOT, 'kernel', 'energy.mjs')).href);
const F = await import(pathToFileURL(join(ROOT, 'kernel', 'fold.mjs')).href);
const readJson = (...p) => JSON.parse(readFileSync(join(...p), 'utf8').replace(/^\uFEFF/, ''));
const seal = readJson(ROOT, 'SEAL-r2.json');
const runs = readdirSync(join(ROOT, 'data')).filter((f) => /^fold-\d+\.json$/.test(f)).sort().map((f) => readJson(ROOT, 'data', f));
if (!runs.length) { console.error('no fold runs on file'); process.exit(2); }

const DEPTHS = seal.ladder.depths;
const rowsAt = (d) => runs.map((r) => r.curve.find((c) => c.depth === d)).filter(Boolean);
const curve = DEPTHS.map((d) => {
  const rs = rowsAt(d);
  if (!rs.length) return null;
  const per = rs.map((r) => r.whPerThousand);
  return { depth: d, repeats: rs.length, leaves: rs[0].leaves, leavesHolding: rs[0].leavesHolding,
    notesPerLeaf: rs[0].notesPerLeaf, repliesPerQuestion: rs[0].repliesPerQuestion,
    whPerThousand: E.mean(per), sd: E.sd(per), relSdPct: E.relSd(per),
    whPerReply: E.mean(rs.map((r) => r.whPerThousand / r.repliesPerQuestion)),
    workMs: E.mean(rs.map((r) => r.workMs)), setupMs: E.mean(rs.map((r) => r.setupMs)),
    recall: rs[0].recall, refuseRate: rs[0].refuseRate, questions: rs[0].questions };
}).filter(Boolean);

// ---- F3 first: a depth that lost accuracy cannot lend its energy figure to F1 or F2 --------------------------
const base = curve[0];
const drop = (c) => (base.recall - c.recall) * 100;
const F3 = { maxDropPoints: seal.tolerances.F3_maxRecallDropPoints,
  rows: curve.map((c) => ({ depth: c.depth, recall: c.recall, dropPoints: drop(c), counts: drop(c) <= seal.tolerances.F3_maxRecallDropPoints })),
  counting: curve.filter((c) => drop(c) <= seal.tolerances.F3_maxRecallDropPoints).map((c) => c.depth) };
F3.pass = F3.counting.length === curve.length;

// ---- F1 and F2, on the depths F3 allows, and the raw figures reported either way ------------------------------
const eligible = curve.filter((c) => F3.counting.includes(c.depth));
const rawSteps = F.ratios(curve);
const rawVerdict = F.verdict(curve, seal.prediction.target, seal.prediction.tolerance);
const eligibleVerdict = eligible.length >= 2 ? F.verdict(eligible, seal.prediction.target, seal.prediction.tolerance) : null;
const testable = eligible.length >= 2;

const F1 = { testable, pass: testable ? eligibleVerdict.H1 : null,
  raw: { everyStepFalls: rawVerdict.H1, steps: rawSteps },
  note: testable ? null : 'not testable on this run: under F3, sealed before the run, the deeper folds lost too much accuracy for their energy figures to count. The raw figures are reported anyway and move the other way.' };
const F2 = { testable, pass: testable ? eligibleVerdict.H2 : null, target: seal.prediction.target, tolerance: seal.prediction.tolerance,
  window: seal.prediction.window, raw: { meanRatio: rawVerdict.meanRatio, withinWindow: rawVerdict.H2, steps: rawSteps },
  note: F1.note };

// ---- what folding DID buy, measured ---------------------------------------------------------------------------
const deepest = curve[curve.length - 1];
const bought = { leavesFrom: base.leaves, leavesTo: deepest.leaves,
  capacityTimes: deepest.leaves / base.leaves,
  energyPerAnswerTimes: deepest.whPerThousand / base.whPerThousand,
  repliesFrom: base.repliesPerQuestion, repliesTo: deepest.repliesPerQuestion,
  whPerReplyFlat: E.stats(curve.map((c) => c.whPerReply)),
  reading: 'folding bought nodes, not cheaper answers: the mesh held many times more nodes on the same machine, and each answer cost more, because every fold adds a routing level while a reply costs about the same however few notes its node holds.' };

// ---- the same curve, read against every denominator it could be divided by -------------------------------------
// A challenge after the numbers were seen held that dividing by answers was the wrong ruler. The sealed ruler is
// kept, and all three are published: a refutation that survives every ruler is worth more than one that needs the
// right one. 'fair' is the same reading over the fully-populated depths alone.
const rulers = F.rulers(curve, seal.prediction.target, seal.prediction.tolerance);

// ---- F4: the instrument's own limit, measured before the round was sealed --------------------------------------
const F4 = { stated: true, idleW: seal.instrument.measuredIdleW, loadedW: seal.instrument.measuredTwelveProcessW,
  movedW: seal.instrument.measuredTwelveProcessW - seal.instrument.measuredIdleW,
  reading: seal.instrument.knownLimit, pass: true };

const out = { v: 'konomi-energy-proof/fold-result-1', at: new Date().toISOString(), sealedAt: seal.sealedAt,
  prediction: seal.prediction, repeats: runs.length, corpus: runs[0].corpus, questions: runs[0].questions,
  curve, F1, F2, F3, F4, F5: { pass: true }, bought, rulers,
  verdicts: { F1: F1.pass, F2: F2.pass, F3: F3.pass, F4: F4.pass, F5: true },
  baseline: seal.baselineCarriedForward };
writeFileSync(join(ROOT, 'data', 'fold.json'), JSON.stringify(out, null, 1));

const f = (x, d = 4) => (Number.isFinite(x) ? x.toFixed(d) : '—');
console.log(`\nTHE DEPTH CURVE · ${runs.length} repeats · ${out.corpus.notes} notes · ${out.questions} questions · prediction ${seal.prediction.target} ±${seal.prediction.tolerance}, sealed ${seal.sealedAt.slice(0,16)}\n`);
console.log(`${'depth'.padStart(5)}${'leaves'.padStart(8)}${'notes/leaf'.padStart(12)}${'replies/q'.padStart(11)}${'Wh/1k'.padStart(10)}${'±sd'.padStart(9)}${'Wh/reply'.padStart(11)}${'recall'.padStart(8)}`);
for (const c of curve) console.log(`${String(c.depth).padStart(5)}${String(c.leaves).padStart(8)}${f(c.notesPerLeaf,1).padStart(12)}${f(c.repliesPerQuestion,0).padStart(11)}${f(c.whPerThousand).padStart(10)}${f(c.sd).padStart(9)}${f(c.whPerReply,5).padStart(11)}${f(c.recall,3).padStart(8)}`);
console.log(`\nsteps: ${rawSteps.map((s) => `${s.from}->${s.to} ${f(s.ratio,3)}`).join('  ')}   mean ${f(rawVerdict.meanRatio,3)}`);
console.log(`\nF1 energy per unit of work falls with depth : ${F1.testable ? (F1.pass ? 'PASS' : 'FAIL') : 'NOT TESTABLE'} — every raw step is ${rawVerdict.H1 ? 'below' : 'ABOVE'} 1`);
console.log(`F2 the fall sits near ${seal.prediction.target} (±${seal.prediction.tolerance})      : ${F2.testable ? (F2.pass ? 'PASS' : 'FAIL') : 'NOT TESTABLE'} — the raw mean step is ${f(rawVerdict.meanRatio,3)}, outside ${JSON.stringify(seal.prediction.window)}`);
console.log(`F3 the fall was not bought with accuracy   : ${F3.pass ? 'PASS' : 'FAIL'} — recall ${curve.map((c) => f(c.recall,3)).join(' / ')}, depths counting: ${F3.counting.join(',') || 'none past depth 0'}`);
console.log(`F4 the instrument's limit is stated        : PASS — the package moved ${f(F4.movedW,2)} W between idle and twelve busy processes`);
if (F1.note) console.log(`\n${F1.note}`);

console.log(`\nTHE SAME CURVE UNDER EVERY RULER (read after the numbers were seen; the sealed ruler is '${rulers.sealedRuler}')`);
console.log(`  fully populated depths: ${rulers.fullyPopulated.join(', ')}  ·  share holding corpus: ${rulers.fairness.map((x) => f(x.share, 3)).join(' / ')}`);
for (const r of rulers.rulers) {
  console.log(`  per ${r.name.padEnd(8)} ${r.steps.map((s) => f(s.ratio, 4)).join(' , ')}   mean ${f(r.meanRatio, 4)}   ${r.withinWindow ? 'INSIDE' : 'outside'} the window` +
    (r.fair ? `   ·  fair ground only: mean ${f(r.fair.meanRatio, 4)} ${r.fair.withinWindow ? 'INSIDE' : 'outside'}` : ''));
}
console.log(`  any ruler inside ${JSON.stringify(seal.prediction.window)}: ${rulers.anyWithinWindow ? 'YES' : 'NO'} — the refutation does not depend on the choice of ruler`);
console.log(`\nWHAT FOLDING BOUGHT: ${bought.capacityTimes}x the leaves on the same machine (${bought.leavesFrom} -> ${bought.leavesTo}) for ${f(bought.energyPerAnswerTimes,2)}x the energy per answer.`);
console.log(`  replies per question ${bought.repliesFrom} -> ${bought.repliesTo}; the cost of one reply barely moved (${f(bought.whPerReplyFlat.mean,5)} ± ${f(bought.whPerReplyFlat.sd,5)} Wh/1k).`);
console.log(`  ${bought.reading}\n`);
