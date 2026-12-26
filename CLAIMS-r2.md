# CLAIMS — konomi-energy-proof, round 2: energy against fold depth

Registered **before** the first measured run of this round and frozen in `SEAL-r2.json`. Round 1's flat comparison
— a sovereign cube against a rented GPU — stands unchanged and becomes the **baseline**. The **result** of this
round is the depth curve.

## The prediction, written down first and allowed to fail

The mesh is folded into itself. Depth 0 is one cube of eight leaves; each fold replaces every leaf with nine, so
the leaves go **8 → 72 → 648 → 5,832** at depths 0, 1, 2, 3. The corpus does not change and the questions do not
change: each fold simply leaves every node holding a ninth of what it held before. A question is **not broadcast**
— it descends, so it costs 8 replies at the top and 9 more at each level below, however many leaves exist.

> **If compute density per watt follows fold depth rather than transistor count, then energy per unit of work
> falls as the mesh is folded deeper.**

| | claim | the bar, set before the run |
| --- | --- | --- |
| **F1** | energy per unit of work **falls** as depth rises | the ratio between each consecutive pair of depths is **< 1**, at every step measured |
| **F2** | it falls at a **constant ratio near 0.618** | every consecutive ratio lies within **0.618 ± 0.12** (that is, 0.498 to 0.738), and so does their mean |
| **F3** | the fall is not bought with accuracy | recall is reported at every depth; any depth whose recall is more than **5 points** below depth 0's is marked as paid for in accuracy, and its energy figure does not count toward F1 or F2 |
| **F4** | the instrument's own limit is stated, not hidden | this machine's package power is measured idle and under a verified twelve-process load before the run; if it does not move, the page says so and says what that means for the figure |
| **F5** | no fabricated number | every figure traces to `data/fold.json`, re-derived in the browser |

**0.618 is a prediction here, never a knob.** It is written down before the first measured run and nothing is
fitted to it afterwards. If the curve is flat, or rises, or falls at a ratio nowhere near it, **that is the
result** and it is published with the numbers.

## The workload, fixed before the run

The same grounded-recall task as round 1, on a larger corpus because one cube folded three times has 5,832 leaves
and a leaf holding no notes measures emptiness rather than folding: **10,038 notes** from the 44 books of the seal
and dev bins — no model in this build was trained on either bin — and **120 questions**, including questions no
note answers, which the mesh must refuse. Notes per leaf: about 1,255 at depth 0, 139 at depth 1, 15 at depth 2
and 1.7 at depth 3. Depth 3 is deliberately at the edge of what this corpus can fill, and that is reported.

## The instrument, and the thing it cannot see

The processor's own Intel RAPL counters, as in round 1, but read **inside one run** at each phase boundary rather
than by subtracting two separately measured runs. That subtraction was the named cause of round 1's **E2 red**,
and this round fixes it at that cause.

Measured before this round was sealed, and stated here because it governs how every figure below must be read:
**twelve verified busy processes move this machine's package power by less than a fifth of a watt.** The processor
is a 15 W part and reads 14.5–15.1 W whether it is carrying its ordinary background or saturated. It sits at its
sustained power limit. **On a machine at its limit, work is paid in time, not in extra watts** — so energy over a
phase is its duration multiplied by a nearly constant draw. That does not make the energy figure wrong; it makes
it a measurement of occupancy, and the page says so.
