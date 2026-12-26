// fold.mjs — the cube folded into itself: a cube of cubes.
//
// Depth 0 is one cube: eight vertices on the corners of a 3-bit address, and the centre that reads all eight in a
// single hop. Folding once replaces each leaf with nine, so the leaves go 8 -> 72 -> 648 -> 5832 as the depth goes
// 0 -> 1 -> 2 -> 3. The corpus is dealt across the leaves, so each fold leaves every node holding a ninth of what
// it held before: more nodes, each smaller, in the same machine.
//
// A question does NOT go to every leaf. It descends: the top cube's eight vertices answer, the centre picks the
// branch, and the question goes down that branch alone. So the work one question costs is 8 + 9d replies however
// many leaves there are, while the leaves themselves grow as 8 x 9^d.
//
// Pure and total: a bad input yields null, never an exception.
import { VERTICES, neighbours, addr, betterOf, omegaView } from './cube.mjs';

export const BRANCH = 9;

/** leaves(d) → how many leaf nodes a fold of depth d has: 8, 72, 648, 5832 */
export function leaves(d) {
  if (!Number.isInteger(d) || d < 0 || d > 12) return null;
  return VERTICES * Math.pow(BRANCH, d);
}

/** nodes(d) → every node in the fold, the centres included */
export function nodes(d) {
  if (!Number.isInteger(d) || d < 0 || d > 12) return null;
  let total = 1;                                     // the top centre
  let level = VERTICES;
  for (let k = 0; k <= d; k++) { total += level; if (k < d) { total += level; level *= BRANCH; } }
  return total;
}

/** repliesPerQuestion(d) → the replies one descending question costs: the top cube's eight, then nine a level down */
export function repliesPerQuestion(d) {
  if (!Number.isInteger(d) || d < 0 || d > 12) return null;
  return VERTICES + BRANCH * d;
}

/** notesPerLeaf(corpus, d) → how much of the corpus each leaf is left holding */
export function notesPerLeaf(corpus, d) {
  const L = leaves(d);
  if (L === null || !Number.isInteger(corpus) || corpus < 0) return null;
  return corpus / L;
}

/** path(leaf, d) → the route down to a leaf: which of the eight at the top, then which of nine at each level */
export function path(leaf, d) {
  const L = leaves(d);
  if (L === null || !Number.isInteger(leaf) || leaf < 0 || leaf >= L) return null;
  const out = [];
  let rest = leaf;
  const span = Math.pow(BRANCH, d);
  out.push(Math.floor(rest / span));
  rest = rest % span;
  for (let k = d; k > 0; k--) { const s = Math.pow(BRANCH, k - 1); out.push(Math.floor(rest / s)); rest = rest % s; }
  return out;
}

/** leafOf(route, d) → the leaf a route arrives at; the inverse of path */
export function leafOf(route, d) {
  const L = leaves(d);
  if (L === null || !Array.isArray(route) || route.length !== d + 1) return null;
  if (!Number.isInteger(route[0]) || route[0] < 0 || route[0] >= VERTICES) return null;
  let leaf = route[0] * Math.pow(BRANCH, d);
  for (let k = 1; k <= d; k++) {
    const step = route[k];
    if (!Number.isInteger(step) || step < 0 || step >= BRANCH) return null;
    leaf += step * Math.pow(BRANCH, d - k);
  }
  return leaf;
}

/** descend(d, askLevel) → the route the question takes and what it cost.
 *  askLevel(level, candidates) is given the branch indices to choose between and returns the one it picks and the
 *  replies it spent doing so; a level that answers nothing stops the descent where it stands. */
export function descend(d, askLevel) {
  if (!Number.isInteger(d) || d < 0 || d > 12 || typeof askLevel !== 'function') return null;
  const route = [];
  let replies = 0;
  for (let k = 0; k <= d; k++) {
    const width = k === 0 ? VERTICES : BRANCH;
    let r;
    try { r = askLevel(k, width, route.slice()); } catch { return null; }
    if (!r || !Number.isInteger(r.pick) || r.pick < 0 || r.pick >= width) return { route, replies, stoppedAt: k, refused: true };
    replies += Number.isFinite(r.replies) ? r.replies : width;
    route.push(r.pick);
  }
  return { route, replies, leaf: leafOf(route, d), refused: false, hops: d + 1 };
}

/** ratios(curve) → the step between one depth and the next, which is what the prediction is about.
 *  curve is [{ depth, whPerThousand }] in depth order. */
export function ratios(curve) {
  if (!Array.isArray(curve) || curve.length < 2) return null;
  const out = [];
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1], b = curve[i];
    if (!a || !b || !Number.isFinite(a.whPerThousand) || !Number.isFinite(b.whPerThousand) || a.whPerThousand === 0) return null;
    out.push({ from: a.depth, to: b.depth, ratio: b.whPerThousand / a.whPerThousand });
  }
  return out;
}

/** verdict(curve, target, tol) → the pre-registered prediction, judged.
 *  H1: energy per unit of work falls at every step. H2: every step sits within tol of target. */
export function verdict(curve, target, tol) {
  const rs = ratios(curve);
  if (!rs || !Number.isFinite(target) || !Number.isFinite(tol) || tol < 0) return null;
  const falls = rs.every((r) => r.ratio < 1);
  const mean = rs.reduce((s, r) => s + r.ratio, 0) / rs.length;
  const within = rs.every((r) => Math.abs(r.ratio - target) <= tol);
  return { H1: falls, H2: within, steps: rs, meanRatio: mean, target, tol,
    meanWithin: Math.abs(mean - target) <= tol };
}
