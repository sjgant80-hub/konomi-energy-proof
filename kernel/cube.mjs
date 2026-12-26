// cube.mjs — the nine-node Konomi cube: eight vertex nodes on the corners of a 3-bit cube, plus the
// central Omega node that reads all eight at once.
//
// This is a TOPOLOGY layer only. The nodes themselves, their femto brains, their recall stores and their
// two-byte tongue messages are konomi-mesh's organs, vendored byte-for-byte under vendor/organs/konomi-mesh
// and used unchanged. Nothing here rebuilds a mesh; it addresses one.
//
//   addr(i)            the vertex's 3-bit address, 000..111
//   neighbours(i)      its three neighbours - the addresses one bit away. Every vertex has exactly three.
//   exchange(bests,r)  r rounds of neighbour exchange. On a 3-cube, three rounds saturate: after them every
//                      vertex holds the whole cube's best. This is the ring path - no centre.
//   omegaView(bests)   the centre's path: all eight arrive at once, in one hop, and are read together.
//   wireMessages(mode) how many messages each path puts on the wire for one question.
//
// Pure and total: a bad input yields null, never an exception.

export const VERTICES = 8;
export const OMEGA = 8;
export const BITS = 3;
export const SURE_WEIGHT = { unsure: 0, maybe: 1, likely: 2, certain: 3 };

/** addr(i) → the 3-bit address of vertex i, or null */
export function addr(i) {
  if (!Number.isInteger(i) || i < 0 || i >= VERTICES) return null;
  return i.toString(2).padStart(BITS, '0');
}

/** neighbours(i) → the three vertices one bit away (ascending), or null */
export function neighbours(i) {
  if (!Number.isInteger(i) || i < 0 || i >= VERTICES) return null;
  return [i ^ 1, i ^ 2, i ^ 4].sort((a, b) => a - b);
}

/** betterOf(a, b) → the stronger of two vertex bests: an answer beats a hold, then surer, then higher coverage,
 *  then the lower vertex index, so the fold is deterministic and order-free. */
export function betterOf(a, b) {
  if (!a) return b || null;
  if (!b) return a || null;
  const ans = (x) => (x.intent === 'answer' ? 1 : 0);
  if (ans(a) !== ans(b)) return ans(a) > ans(b) ? a : b;
  const w = (x) => SURE_WEIGHT[x.sure] ?? 0;
  if (w(a) !== w(b)) return w(a) > w(b) ? a : b;
  const c = (x) => (Number.isFinite(x.coverage) ? x.coverage : -1);
  if (c(a) !== c(b)) return c(a) > c(b) ? a : b;
  return (a.from ?? 99) <= (b.from ?? 99) ? a : b;
}

/** exchange(bests, rounds) → { views, messages, rounds }: `rounds` rounds in which every vertex merges what its
 *  three neighbours hold into what it holds. views[i] is what vertex i knows when the rounds are done.
 *  On a 3-cube three rounds reach every corner from every corner; fewer rounds leave corners blind. */
export function exchange(bests, rounds = BITS) {
  if (!Array.isArray(bests) || bests.length !== VERTICES) return null;
  if (!Number.isInteger(rounds) || rounds < 0) return null;
  let views = bests.map((b) => (b ? { ...b } : null));
  let messages = 0;
  for (let r = 0; r < rounds; r++) {
    const next = views.map((v) => (v ? { ...v } : null));
    for (let i = 0; i < VERTICES; i++) {
      for (const j of neighbours(i)) { next[i] = betterOf(next[i], views[j]); messages++; }
    }
    views = next;
  }
  return { views, messages, rounds };
}

/** omegaView(bests) → what the centre reads: every vertex's message in one hop, the topic by weighted vote and
 *  the note from the surest vertex. The vote is konomi-mesh's gather rule, applied at the centre. */
export function omegaView(bests) {
  if (!Array.isArray(bests) || bests.length !== VERTICES) return null;
  const votes = new Map();
  let winner = null, messages = 0;
  for (const b of bests) {
    messages++;
    if (!b || b.intent !== 'answer') continue;
    const w = SURE_WEIGHT[b.sure] ?? 0;
    votes.set(b.topic, (votes.get(b.topic) || 0) + w + 1);
    winner = betterOf(winner, b);
  }
  if (!winner) return { refused: true, topic: '', id: -1, from: -1, messages, hops: 1 };
  let top = '', tv = -1;
  for (const [t, v] of votes) if (v > tv) { tv = v; top = t; }
  return { refused: false, topic: top, id: winner.id, from: winner.from, messages, hops: 1 };
}

/** ringView(ex, asked) → what the ring path answers when the question came in at vertex `asked` and there is no
 *  centre: that vertex's own view once the rounds are done. */
export function ringView(ex, asked = 0) {
  if (!ex || !Array.isArray(ex.views) || !Number.isInteger(asked) || asked < 0 || asked >= VERTICES) return null;
  const v = ex.views[asked];
  if (!v || v.intent !== 'answer') return { refused: true, topic: '', id: -1, from: -1, messages: ex.messages, hops: ex.rounds };
  return { refused: false, topic: v.topic, id: v.id, from: v.from, messages: ex.messages, hops: ex.rounds };
}

/** wireMessages(mode, rounds) → the messages one question puts on the wire. The ring pays three rounds across
 *  three neighbours at every corner; the centre is paid once. */
export function wireMessages(mode, rounds = BITS) {
  if (mode === 'omega') return VERTICES;
  if (mode === 'ring') return VERTICES * BITS * (Number.isInteger(rounds) && rounds >= 0 ? rounds : BITS);
  if (mode === 'alone') return 0;
  return null;
}

/** saturated(rounds) → whether `rounds` rounds of neighbour exchange reach every corner from every corner */
export const saturated = (rounds) => Number.isInteger(rounds) && rounds >= BITS;
