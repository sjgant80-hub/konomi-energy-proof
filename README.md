**Live: https://sjgant80-hub.github.io/konomi-energy-proof/**

# Konomi Energy Proof

Put your own AI workload and your own electricity tariff in, and the page tells you what that work costs in watts
and in pounds on machines you own, against the same work on a rented cloud GPU. Both figures are measured on real
hardware, from the chips' own energy counters. Nothing you type leaves your browser.

| the sealed run | |
| --- | --- |
| **On machines you own** | **0.8242 Wh** per 1,000 grounded answers (±0.2680), nine nodes on one laptop processor, 5 repeats |
| **On a rented cloud GPU** | **2.7844 Wh** per 1,000 grounded answers (±0.0137), NVIDIA GeForce RTX 4090, 2 warm repeats |
| **The gap** | **3.4×**, silicon to silicon — processor package against GPU board |
| **Right answers** | 96.1% on your own machines against 67.1% on the rented GPU, same questions, same marking |
| **Per 1,000 *right* answers** | 1.3096 Wh against 6.3331 Wh — **4.8×** |

| | the claims, fixed before the run | verdict |
| --- | --- | --- |
| **E1** | the instrument is real | pass · the two counters agree to 2.92% on average, 3.31% at worst, against a 5% bar |
| **E2** | the sovereign number | **red, kept** · 0.8242 Wh per 1,000, 32.5% spread over 5 repeats against a 15% bar |
| **E3** | the ninth node pays for itself | **red, kept** · energy 0.887×, wire 10.0×, recall +0.0 points |
| **E4** | the rented baseline | pass · measured on a datacentre GPU from the card's own power sensor, same corpus hash |
| **E5** | three rounds saturate the cube | pass · 47.4% at one round, 77.6% at two, 96.1% at three, against 96.1% undivided |
| **E6** | no fabricated number | pass · every figure on the page is read from a file in `data/` and worked out again in your browser |

The claims were registered in [CLAIMS.md](CLAIMS.md) and frozen in [SEAL.json](SEAL.json) before the first measured
run. The verdicts and the numbers are on the live page, worked out in your browser from
[data/result.json](data/result.json).

## What the measurement found against this build

Lowest energy cost wins is a rule, so it has to be allowed to go against the build that wrote it. It did.

| path | Wh / 1,000 answers | spread | right | work |
| --- | --- | --- | --- | --- |
| one corner alone, no exchange | 0.0000 | ±0.0221 | 10.5% | 4.5s |
| the whole corpus on one node | 0.0580 | ±0.0619 | 96.1% | 11.4s |
| the same eight corners, no centre | 0.7310 | ±0.6018 | 96.1% | 24.5s |
| the nine-node cube, with its centre | 0.8242 | ±0.2680 | 96.1% | 15.4s |

**On one machine, at this scale, the cube is not the cheaper path.** The whole corpus on a single node answered the
same questions for **14.2× less current** at the same recall, and the two are
6.2 standard errors apart — a real gap, not noise.

**What the cube is for, then.** Not spending less current on one laptop. It is for answering when no single node may
hold more than its own eighth of the material, and for keeping on answering as the device gets smaller. Both paths
are sovereign and both beat the rented GPU; the cube is the one that still works when one machine cannot hold
everything.

One row in that table clamped — the single corner's full run read below its own setup run. That is the measurement
floor showing through, not free work, and it is left in rather than dropped.

## The two claims that came back red

**E2 — the sovereign number is not stable enough at the bar it was given.** 0.8242 Wh per 1,000
answers with a 32.5% spread against a 15% bar. The named cause: the work's energy is the
difference between two separately measured runs, each small against this machine's 15.26 W idle floor, so
the subtraction carries the floor's noise. The next round fixes that cause by reading the counters at the phase
boundary inside one run instead of subtracting two.

**E3 — the ninth node did not meet its sealed energy bar on the sealed run.** It passed on the wire (10× fewer
messages, three rounds down to one hop) and lost nothing on recall, but on electricity the sealed run put it at
0.887× — a gap of only 0.32 standard errors, which is not a gap. Run eight times
longer the gap does resolve, at 1.548× and 2.37 standard errors — but that is a
second measurement, and **the sealed claim stays red.** The corpus's "the observer pays for itself at about 4.5×" is
**not confirmed at 4.5× on energy** by this run; what is confirmed is ten times fewer messages and three hops down to one.

## What was measured, and how

**The workload.** 116 questions over 495 notes cut from six public-domain books that nothing in this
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

**The rented side, the same way.** The same corpus — same SHA-256 — the same 116 questions and the same
marking, answered by a qwen2.5:7b-instruct model retrieving with nomic-embed-text on a NVIDIA GeForce RTX 4090, with its
energy read from the card's own power sensor at 5 Hz and integrated. Its first run is reported apart because it
included reading the model into the card; the published figure is the warm one, which is the figure that favours
the rented side.

## Round 2 — energy against fold depth, predicted before the run and refuted by it

Written down in [CLAIMS-r2.md](CLAIMS-r2.md) and frozen in [SEAL-r2.json](SEAL-r2.json) at
2026-12-26 05:30 UTC, before any work-phase number existed: fold the mesh deeper and energy per
answer falls at a steady ratio near **0.618**, window 0.498 to 0.738.

| depth | leaves | holding corpus | notes each | replies / question | Wh / 1,000 answers | right |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 8 | 8 | 1254.75 | 9 | **0.1410** ±0.0337 | 15.0% |
| 1 | 72 | 72 | 139.42 | 18 | **0.2307** ±0.0386 | 6.3% |
| 2 | 648 | 648 | 15.49 | 27 | **0.3276** ±0.0287 | 7.5% |
| 3 | 5,832 | 4,791 | 1.72 | 36 | **0.5254** ±0.0516 | 6.3% |

**It rose at every fold:** 1.6362 · 1.4202 · 1.6036 — a mean step of
**1.5533×** where 0.618 was predicted. The same 10,038 notes and the same
120 questions at every depth, 3 repeats of the whole ladder.

**Why, measured rather than argued.** Each fold adds one routing level, so a question costs
9 replies at depth 0 and 36 at depth 3, while the cost of one reply barely
moves: 0.01380 ± 0.00162 Wh per 1,000 **replies**. A reply is paid mostly in
fixed overhead, so the saving from each node holding a ninth as much never arrives.

**What folding did buy.** 729× the nodes on the same machine, 8 to
5,832 leaves, for 3.73× the energy per answer. More mesh in the same box is real
and measured. Cheaper answers are not.

**Weaker than a plain failure.** F3, sealed before the run, says a depth losing more than 5 points of recall
cannot lend its energy figure to the prediction. Every deeper fold did, so on its own sealed terms the prediction is
**not tested** here — and the raw figures are published anyway and move the other way.

### Does the answer depend on how the work was counted? No.

A reading of this run held the curve had been divided by the wrong quantity, because a question costs
9 replies at depth 0 and 36 at depth 3, and that per reply the curve is flat. The arithmetic is right.
The figure is per 1,000 **answered questions** — the same 120 questions over the same 10,038 notes at every
depth — so the delivered task is held fixed and the extra replies are cost, not work. The sealed ruler was kept and
all three are published, because a result that survives every ruler beats one that needs the right ruler.

| ruler | step by step | mean step | window 0.498–0.738 | fully-populated depths only |
| --- | --- | --- | --- | --- |
| per answer | 1.6362 · 1.4202 · 1.6036 | **1.5533×** | **outside** | 1.5282× **outside** |
| per reply | 0.8181 · 0.9468 · 1.2027 | **0.9892×** | **outside** | 0.8825× **outside** |
| per leaf | 0.1818 · 0.1578 · 0.1782 | **0.1726×** | **outside** | 0.1698× **outside** |

**No ruler lands inside the window declared before the run.** Per reply the curve is flat, and flat is not a fall.
Per leaf it falls far faster than 0.618, which is what dividing by a count that grows nine-fold a step does to any mesh.

The same reading also found depth 3 is not fair ground: only
4,791 of its
5,832 leaves hold any corpus, so it is partly measuring the cost of addressing
empty air. Depths 0, 1, 2 are fully populated. On those alone the mean step is
**1.5282×**. The prediction fails on perfectly fair ground too.

**F4, and it governs every energy claim made on this machine.** Twelve verified busy processes move the package by
-0.13 W. The part is at its sustained 15.1 W limit, so work here is paid in **time**, not in extra watts.

## What changed after the seal

2.92% is not a number that moved. The claims, the tolerances, the corpus, the quiz and the cube
topology are exactly as sealed, and the one verdict that changed after the numbers were seen went **from a false pass
to a red**: `verdictE3` was reading unprefixed tolerance keys against a seal that names them with an `E3_` prefix, so
every bar read as undefined and E3 came back a pass it had not earned. The full record, including the two gated
kernels that were written after the seal and before the run, is in
[data/seal-diff.json](data/seal-diff.json) and on the live page.

## What these figures leave out

- **Memory.** This processor does not wire up its `DRAM` energy counter, so memory is outside the figure on the
  owned side.
- **The rest of the machine.** The figure is the processor package — not the screen, the disk, the fans or the
  power supply. The rented figure is the GPU board, not its host or the building.
- **The datacentre.** Cooling, power conversion and distribution sit on top of the rented figure, not inside it.
- **Other devices.** No second machine was available, so the cube ran as nine processes on one processor. Every
  message between them is counted; what a message costs on a real network between real machines is not.
- **The background.** The machine was doing its normal work throughout. Its idle draw was 15.26 W at
  the package across five readings of a minute each, and the repeats carry the spread.

## The organs this stands on

Nothing here was rebuilt. [konomi-mesh](https://github.com/sjgant80-hub/konomi-mesh) is carried in byte for byte and
pinned by SHA-256 ([vendor/organs/konomi-mesh/SOURCE.json](vendor/organs/konomi-mesh/SOURCE.json)), with the organs
it carries — femto-cube, live-weights, emergent-language, platonic-stitch, world-engine. The page is built on the
[house standard](https://github.com/sjgant80-hub/house-standard). The gate is
[witness](https://github.com/sjgant80-hub/witness). The one new kernel is the cube's addressing and its exchange
rounds, in [kernel/cube.mjs](kernel/cube.mjs).

## Run it yourself

The corpus is cut from Project Gutenberg texts named `pg<number>.txt`. Point `WEAVE_BOOKS` at your copy of them,
or put them in `./books`.

```
node scripts/run-cube-procs.mjs --mode omega --quiz 20 --books 6 --per 140   # the cube, nine real processes
powershell -File scripts/calibrate.ps1                                        # prove the counters' units here
powershell -File scripts/measure-all.ps1                                      # the whole measured matrix
node scripts/analyse.mjs                                                      # every published figure
node scripts/energy-gate.mjs --paths                                          # rank the paths, cheapest first
node scripts/gates.mjs --witness <path to witness.mjs>                        # the mutation gate
```

MIT licence (holder Simon Gant). Built by Kar. Supplied by [AI Native Solutions](https://www.ai-nativesolutions.com).

Powered by the Konomi architecture, created by Thomas Frumkin.

DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
