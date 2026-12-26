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

**The workload.** 116 questions over undefined notes cut from six public-domain books that nothing in this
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
