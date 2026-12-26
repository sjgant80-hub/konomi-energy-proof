// readme.mjs — write README.md from the recorded run. No figure in the README is typed by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const R = JSON.parse(readFileSync(join(ROOT, 'data', 'result.json'), 'utf8'));
const D = JSON.parse(readFileSync(join(ROOT, 'data', 'fold.json'), 'utf8'));
const g = R.ratio, om = R.modes.omega, e4 = R.E4;
const n = (x, d = 4) => (Number.isFinite(x) ? x.toFixed(d) : '—');
const pc = (x) => (Number.isFinite(x) ? (x * 100).toFixed(1) + '%' : '—');
const RULER = { answers: 'per answer', replies: 'per reply', leaves: 'per leaf' };
const mark = (p) => (p ? 'pass' : '**red, kept**');

const md = `**Live: https://sjgant80-hub.github.io/konomi-energy-proof/**

# Konomi Energy Proof

Put your own AI workload and your own electricity tariff in, and the page tells you what that work costs in watts
and in pounds on machines you own, against the same work on a rented cloud GPU. Both figures are measured on real
hardware, from the chips' own energy counters. Nothing you type leaves your browser.

| the sealed run | |
| --- | --- |
| **On machines you own** | **${n(g.sovereignWhPerThousand)} Wh** per 1,000 grounded answers (±${n(om.whPerThousandSd)}), nine nodes on one laptop processor, ${om.repeats} repeats |
| **On a rented cloud GPU** | **${n(e4.whPerThousand.mean)} Wh** per 1,000 grounded answers (±${n(e4.whPerThousand.sd)}), ${e4.gpu.split(',')[0]}, ${e4.repeats} warm repeats |
| **The gap** | **${n(g.times, 1)}×**, silicon to silicon — processor package against GPU board |
| **Right answers** | ${pc(g.sovereignRecall)} on your own machines against ${pc(g.rentedRecall)} on the rented GPU, same questions, same marking |
| **Per 1,000 *right* answers** | ${n(g.sovereignWhPerThousandCorrect)} Wh against ${n(g.rentedWhPerThousandCorrect)} Wh — **${n(g.timesPerCorrect, 1)}×** |

| | the claims, fixed before the run | verdict |
| --- | --- | --- |
| **E1** | the instrument is real | ${mark(R.verdicts.E1)} · the two counters agree to ${n(R.E1.diffPct.mean, 2)}% on average, ${n(R.E1.diffPct.max, 2)}% at worst, against a 5% bar |
| **E2** | the sovereign number | ${mark(R.verdicts.E2)} · ${n(om.whPerThousand)} Wh per 1,000, ${n(R.E2.relSdPct, 1)}% spread over ${om.repeats} repeats against a ${R.E2.maxRelSdPct}% bar |
| **E3** | the ninth node pays for itself | ${mark(R.verdicts.E3)} · energy ${n(R.E3.energyRatio, 3)}×, wire ${n(R.E3.wireRatio, 1)}×, recall ${R.E3.recallDelta >= 0 ? '+' : ''}${n(R.E3.recallDelta * 100, 1)} points |
| **E4** | the rented baseline | ${mark(R.verdicts.E4)} · measured on a datacentre GPU from the card's own power sensor, same corpus hash |
| **E5** | three rounds saturate the cube | ${mark(R.verdicts.E5)} · ${pc(R.E5.ladder[0].recall)} at one round, ${pc(R.E5.ladder[1].recall)} at two, ${pc(R.E5.ladder[2].recall)} at three, against ${pc(R.E5.undividedRecall)} undivided |
| **E6** | no fabricated number | ${mark(R.verdicts.E6)} · every figure on the page is read from a file in \`data/\` and worked out again in your browser |

The claims were registered in [CLAIMS.md](CLAIMS.md) and frozen in [SEAL.json](SEAL.json) before the first measured
run. The verdicts and the numbers are on the live page, worked out in your browser from
[data/result.json](data/result.json).

## What the measurement found against this build

Lowest energy cost wins is a rule, so it has to be allowed to go against the build that wrote it. It did.

| path | Wh / 1,000 answers | spread | right | work |
| --- | --- | --- | --- | --- |
${R.cheapest ? R.cheapest.paths.map((p) => `| ${({ omega: 'the nine-node cube, with its centre', ring: 'the same eight corners, no centre', single: 'the whole corpus on one node', alone: 'one corner alone, no exchange' })[p.name] || p.name} | ${n(p.whPerThousand)} | ±${n(p.sd)} | ${pc(p.recall)} | ${n(p.workMs / 1000, 1)}s |`).join('\n') : ''}

**On one machine, at this scale, the cube is not the cheaper path.** The whole corpus on a single node answered the
same questions for **${n(R.cheapest ? R.cheapest.timesCheaper : NaN, 1)}× less current** at the same recall, and the two are
${n(R.cheapest ? R.cheapest.singleVsCube.sigmas : NaN, 1)} standard errors apart — a real gap, not noise.

**What the cube is for, then.** Not spending less current on one laptop. It is for answering when no single node may
hold more than its own eighth of the material, and for keeping on answering as the device gets smaller. Both paths
are sovereign and both beat the rented GPU; the cube is the one that still works when one machine cannot hold
everything.

One row in that table clamped — the single corner's full run read below its own setup run. That is the measurement
floor showing through, not free work, and it is left in rather than dropped.

## The two claims that came back red

**E2 — the sovereign number is not stable enough at the bar it was given.** ${n(R.E2.whPerThousand)} Wh per 1,000
answers with a ${n(R.E2.relSdPct, 1)}% spread against a ${R.E2.maxRelSdPct}% bar. The named cause: the work's energy is the
difference between two separately measured runs, each small against this machine's ${n(R.idleW.mean, 2)} W idle floor, so
the subtraction carries the floor's noise. The next round fixes that cause by reading the counters at the phase
boundary inside one run instead of subtracting two.

**E3 — the ninth node did not meet its sealed energy bar on the sealed run.** It passed on the wire (${n(R.E3.wireRatio, 0)}× fewer
messages, three rounds down to one hop) and lost nothing on recall, but on electricity the sealed run put it at
${n(R.E3.energyRatio, 3)}× — a gap of only ${n(R.E3.energyResolvability.sigmas, 2)} standard errors, which is not a gap. Run eight times
longer the gap does resolve, at ${n(R.secondary.observer.energyRatio, 3)}× and ${n(R.secondary.observer.resolvability.sigmas, 2)} standard errors — but that is a
second measurement, and **the sealed claim stays red.** The corpus's "the observer pays for itself at about 4.5×" is
**not confirmed at 4.5× on energy** by this run; what is confirmed is ten times fewer messages and three hops down to one.

## What was measured, and how

**The workload.** ${om.units} questions over ${e4.notes} notes cut from six public-domain books that nothing in this
build was trained on. One unit of work is one grounded answer: the right note quoted, or an honest refusal.

**The cube.** Eight nodes on the corners of a 3-bit cube, addressed 000 to 111, each with exactly three neighbours,
each holding one eighth of the notes and nothing else — and a ninth node at the centre that reads all eight at once.
Every one of them is its own operating-system process.

**The instrument.** The processor's own Intel RAPL energy counters, through the Windows Energy Metering Interface.
The units were established by measurement on this machine, not taken from a specification: the energy counter and
the separate power counter were held against each other on every run of the matrix. Only the cumulative counters are
read, once before and once after each run, so the meter puts no load on what it measures.

**Setup comes off.** Each mode was run twice over: once standing the cube up and answering nothing, once answering
everything. The published figure is the difference, so building the mesh is not charged to the answers.

**The rented side, the same way.** The same corpus — same SHA-256 — the same ${om.units} questions and the same
marking, answered by a ${e4.genModel} model retrieving with ${e4.embModel} on a ${e4.gpu.split(',')[0]}, with its
energy read from the card's own power sensor at 5 Hz and integrated. Its first run is reported apart because it
included reading the model into the card; the published figure is the warm one, which is the figure that favours
the rented side.

## Round 2 — energy against fold depth, predicted before the run and refuted by it

Written down in [CLAIMS-r2.md](CLAIMS-r2.md) and frozen in [SEAL-r2.json](SEAL-r2.json) at
${D.sealedAt.slice(0, 16).replace('T', ' ')} UTC, before any work-phase number existed: fold the mesh deeper and energy per
answer falls at a steady ratio near **${D.prediction.target}**, window ${D.prediction.window[0]} to ${D.prediction.window[1]}.

| depth | leaves | holding corpus | notes each | replies / question | Wh / 1,000 answers | right |
| --- | --- | --- | --- | --- | --- | --- |
${D.curve.map((c) => `| ${c.depth} | ${c.leaves.toLocaleString('en-GB')} | ${c.leavesHolding.toLocaleString('en-GB')} | ${n(c.notesPerLeaf, 2)} | ${n(c.repliesPerQuestion, 0)} | **${n(c.whPerThousand)}** ±${n(c.sd)} | ${pc(c.recall)} |`).join('\n')}

**It rose at every fold:** ${D.F1.raw.steps.map((x) => n(x.ratio, 4)).join(' · ')} — a mean step of
**${n(D.F2.raw.meanRatio, 4)}×** where ${D.prediction.target} was predicted. The same ${D.corpus.notes.toLocaleString('en-GB')} notes and the same
${D.questions} questions at every depth, ${D.repeats} repeats of the whole ladder.

**Why, measured rather than argued.** Each fold adds one routing level, so a question costs
${n(D.curve[0].repliesPerQuestion, 0)} replies at depth ${D.curve[0].depth} and ${n(D.curve[D.curve.length - 1].repliesPerQuestion, 0)} at depth ${D.curve[D.curve.length - 1].depth}, while the cost of one reply barely
moves: ${n(D.bought.whPerReplyFlat.mean, 5)} ± ${n(D.bought.whPerReplyFlat.sd, 5)} Wh per 1,000 **replies**. A reply is paid mostly in
fixed overhead, so the saving from each node holding a ninth as much never arrives.

**What folding did buy.** ${n(D.bought.capacityTimes, 0)}× the nodes on the same machine, ${D.bought.leavesFrom} to
${D.bought.leavesTo.toLocaleString('en-GB')} leaves, for ${n(D.bought.energyPerAnswerTimes, 2)}× the energy per answer. More mesh in the same box is real
and measured. Cheaper answers are not.

**Weaker than a plain failure.** F3, sealed before the run, says a depth losing more than ${D.F3.maxDropPoints} points of recall
cannot lend its energy figure to the prediction. Every deeper fold did, so on its own sealed terms the prediction is
**not tested** here — and the raw figures are published anyway and move the other way.

### Does the answer depend on how the work was counted? No.

A reading of this run held the curve had been divided by the wrong quantity, because a question costs
${n(D.curve[0].repliesPerQuestion, 0)} replies at depth ${D.curve[0].depth} and ${n(D.curve[D.curve.length - 1].repliesPerQuestion, 0)} at depth ${D.curve[D.curve.length - 1].depth}, and that per reply the curve is flat. The arithmetic is right.
The figure is per 1,000 **answered questions** — the same ${D.questions} questions over the same ${D.corpus.notes.toLocaleString('en-GB')} notes at every
depth — so the delivered task is held fixed and the extra replies are cost, not work. The sealed ruler was kept and
all three are published, because a result that survives every ruler beats one that needs the right ruler.

| ruler | step by step | mean step | window ${D.prediction.window[0]}–${D.prediction.window[1]} | fully-populated depths only |
| --- | --- | --- | --- | --- |
${D.rulers.rulers.map((r) => `| ${RULER[r.name] || r.name} | ${r.steps.map((x) => n(x.ratio, 4)).join(' · ')} | **${n(r.meanRatio, 4)}×** | ${r.withinWindow ? 'inside' : '**outside**'} | ${r.fair ? `${n(r.fair.meanRatio, 4)}× ${r.fair.withinWindow ? 'inside' : '**outside**'}` : '—'} |`).join('\n')}

**No ruler lands inside the window declared before the run.** Per reply the curve is flat, and flat is not a fall.
Per leaf it falls far faster than ${D.prediction.target}, which is what dividing by a count that grows nine-fold a step does to any mesh.

The same reading also found depth ${D.rulers.fairness.filter((f) => !f.counts).map((f) => f.depth).join(', ')} is not fair ground: only
${D.rulers.fairness.filter((f) => !f.counts).map((f) => f.holding.toLocaleString('en-GB')).join(', ')} of its
${D.rulers.fairness.filter((f) => !f.counts).map((f) => f.leaves.toLocaleString('en-GB')).join(', ')} leaves hold any corpus, so it is partly measuring the cost of addressing
empty air. Depths ${D.rulers.fullyPopulated.join(', ')} are fully populated. On those alone the mean step is
**${n(D.rulers.rulers[0].fair.meanRatio, 4)}×**. The prediction fails on perfectly fair ground too.

**F4, and it governs every energy claim made on this machine.** Twelve verified busy processes move the package by
${n(D.F4.movedW, 2)} W. The part is at its sustained ${D.F4.idleW} W limit, so work here is paid in **time**, not in extra watts.

## What changed after the seal

${n(R.E1.diffPct.mean, 2)}% is not a number that moved. The claims, the tolerances, the corpus, the quiz and the cube
topology are exactly as sealed, and the one verdict that changed after the numbers were seen went **from a false pass
to a red**: \`verdictE3\` was reading unprefixed tolerance keys against a seal that names them with an \`E3_\` prefix, so
every bar read as undefined and E3 came back a pass it had not earned. The full record, including the two gated
kernels that were written after the seal and before the run, is in
[data/seal-diff.json](data/seal-diff.json) and on the live page.

## What these figures leave out

- **Memory.** This processor does not wire up its \`DRAM\` energy counter, so memory is outside the figure on the
  owned side.
- **The rest of the machine.** The figure is the processor package — not the screen, the disk, the fans or the
  power supply. The rented figure is the GPU board, not its host or the building.
- **The datacentre.** Cooling, power conversion and distribution sit on top of the rented figure, not inside it.
- **Other devices.** No second machine was available, so the cube ran as nine processes on one processor. Every
  message between them is counted; what a message costs on a real network between real machines is not.
- **The background.** The machine was doing its normal work throughout. Its idle draw was ${n(R.idleW.mean, 2)} W at
  the package across five readings of a minute each, and the repeats carry the spread.

## The organs this stands on

Nothing here was rebuilt. [konomi-mesh](https://github.com/sjgant80-hub/konomi-mesh) is carried in byte for byte and
pinned by SHA-256 ([vendor/organs/konomi-mesh/SOURCE.json](vendor/organs/konomi-mesh/SOURCE.json)), with the organs
it carries — femto-cube, live-weights, emergent-language, platonic-stitch, world-engine. The page is built on the
[house standard](https://github.com/sjgant80-hub/house-standard). The gate is
[witness](https://github.com/sjgant80-hub/witness). The one new kernel is the cube's addressing and its exchange
rounds, in [kernel/cube.mjs](kernel/cube.mjs).

## Run it yourself

The corpus is cut from Project Gutenberg texts named \`pg<number>.txt\`. Point \`WEAVE_BOOKS\` at your copy of them,
or put them in \`./books\`.

\`\`\`
node scripts/run-cube-procs.mjs --mode omega --quiz 20 --books 6 --per 140   # the cube, nine real processes
powershell -File scripts/calibrate.ps1                                        # prove the counters' units here
powershell -File scripts/measure-all.ps1                                      # the whole measured matrix
node scripts/analyse.mjs                                                      # every published figure
node scripts/energy-gate.mjs --paths                                          # rank the paths, cheapest first
node scripts/gates.mjs --witness <path to witness.mjs>                        # the mutation gate
\`\`\`

MIT licence (holder Simon Gant). Built by Kar. Supplied by [AI Native Solutions](https://www.ai-nativesolutions.com).

Powered by the Konomi architecture, created by Thomas Frumkin.

DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
`;
writeFileSync(join(ROOT, 'README.md'), md);
console.log(`README.md written · ${md.split('\n').length} lines`);
