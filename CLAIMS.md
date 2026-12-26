# CLAIMS — konomi-energy-proof, round 1

Registered **before** the first measured run and frozen in `SEAL.json`. The numbers that answer them are
measured afterwards and written to `data/`. Nothing below was chosen after seeing a result.

## The workload, fixed before the run

One unit of work = **one grounded answer**: a question put to the mesh, which either quotes the note that
answers it or refuses. The corpus is six public-domain books from the sealed bin — no model in this build was
trained on them — cut into notes, every note dealt to exactly one of eight vertex nodes. The quiz is built by
`konomi-mesh`'s own quiz organ at seed 7, 20 per kind, and includes questions whose answer is in no note at
all, which the mesh must refuse.

Each of the eight vertices is **its own operating-system process**, holding only its own share. The centre,
when the mode has one, is a ninth process.

## The instrument, fixed before the run

Energy is read from the CPU's own **Intel RAPL counters** through the Windows Energy Metering Interface:
`\Energy Meter(RAPL_Package0_PKG)\Energy`. The units were established **by measurement on this machine**
(`scripts/calibrate.ps1`), not assumed: energy in picowatt-hours, power in milliwatts, time in milliseconds.
Only the cumulative counters are read, once before and once after each run, so the meter adds no load to what
it measures.

## Sealed claims

| | claim | the bar, set before the run |
| --- | --- | --- |
| **E1 · the instrument is real** | The energy counter and the independent power counter describe the same electricity. | The two agree within **5%** over the same interval. |
| **E2 · the sovereign number** | The nine-node cube's grounded answers cost a measured number of watt-hours per 1,000 answers, at the CPU package, with the setup's energy subtracted. | Five repeats; the figure is published with ±1 standard deviation. It counts as a number at all only if the relative standard deviation is **≤ 15%**. |
| **E3 · the ninth node pays for itself** | The centre earns its keep against the same eight vertices reaching the same answer by three rounds of neighbour exchange with no centre. | With the centre: recall **no worse than the ring's by more than 1 point**, **strictly fewer messages** on the wire, and energy per 1,000 answers **not higher** than the ring's. The corpus's ~4.5× is the figure under test, recorded whatever it turns out to be. |
| **E4 · the rented baseline** | The same corpus, the same questions and the same success test, answered on a datacentre GPU, with its energy read from the GPU's own power sensor. | Measured on real hardware with a real instrument, or **excluded by name**. The published ratio is silicon-to-silicon — CPU package against GPU board — with what each excludes stated. |
| **E5 · three rounds saturate the cube** | On a 3-bit cube, three rounds of neighbour exchange reach every corner from every corner. | recall(3) ≥ recall(2) ≥ recall(1), recall(1) **strictly below** recall(3), and recall(3) within **1 point** of the same corpus held undivided on one node. |
| **E6 · no fabricated number** | Every figure published traces to a measured file. | Every number on the live page is re-derived in the browser from a file in `data/`. Any device without an instrument is **excluded by name**, never estimated. |

## What this build does not measure, stated before the run

- **DRAM energy.** The `RAPL_Package0_DRAM` domain reads zero on this machine — the counter is not wired here.
  Memory energy is therefore outside the figure, on the sovereign side.
- **The rest of the machine.** The RAPL package counter is the processor package: not the screen, the disk,
  the fans or the power supply's losses. The GPU side is likewise the GPU board, not its host or the building.
  Both figures are the silicon doing the work, and the comparison is like-for-like at that line.
- **The wire.** The cube's nodes are real processes on one machine's cores. Messages between them are counted,
  every one, but a message's energy on a real network between real devices is not metered here.
