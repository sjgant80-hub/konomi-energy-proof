// run-fold.mjs — the depth measurement. The SAME corpus and the SAME questions are put through the cube folded to
// depth 0, 1, 2 and 3; what changes is only how deeply the mesh is folded into itself.
//
// Energy is read from the processor's own counters at the phase boundaries INSIDE this one run, so nothing is a
// difference between two separately measured runs. That is round 1's E2 red being fixed at its named cause.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const V = join(HERE, '..', 'vendor', 'organs', 'konomi-mesh');
const imp = (...p) => import(pathToFileURL(join(...p)).href);
process.env.WEAVE_BOOKS = process.env.WEAVE_BOOKS || join(HERE, '..', 'books');
const { pickBooks, corpusText } = await imp(V, 'tools', 'corpus.mjs');
const { parseCorpus, holdout } = await imp(V, 'src', 'text.mjs');
const { buildStore, ask: storeAsk } = await imp(V, 'src', 'store.mjs');
const { makeQuiz } = await imp(V, 'src', 'quiz.mjs');
const F = await imp(HERE, '..', 'kernel', 'fold.mjs');
const RAPL = await imp(HERE, 'rapl.mjs');

const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CFG = { depths: String(opt('--depths', '0,1,2')).split(',').map(Number),
  books: +opt('--books', 60), perBook: +opt('--per', 4000), minParas: 100, perKind: +opt('--quiz', 20),
  bin: 'seal', corpusSeed: 11, quizSeed: 7, holdEvery: 3, pqK: 128, pqIters: 8, rerank: 0,
  routerSample: +opt('--router', 48), out: opt('--out', ''), probe: process.argv.includes('--probe') };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const log = (...a) => console.log(...a);

// ---- the corpus, once, shared by every depth ----------------------------------------------------------------
const index = JSON.parse(readFileSync(join(V, 'data', 'books-index.json'), 'utf8'));
// the seal and dev bins together: 44 books, none of which any model in this build was trained on (only the train
// bin was). Both are needed because one cube folded three times has 5,832 leaves and the seal bin alone cannot
// fill them - a leaf holding no notes measures emptiness, not folding.
const books = [...pickBooks(index, 'seal', 'energy-fold', 60, CFG.minParas),
               ...pickBooks(index, 'dev', 'energy-fold', 60, CFG.minParas)];
const otherBooks = pickBooks(index, 'train', 'energy-fold-other', 2, CFG.minParas);
const corpus = corpusText(books, CFG.perBook, CFG.corpusSeed);
const otherText = corpusText(otherBooks, 40, 77);
const { topics, items } = parseCorpus(corpus);
const { read: backlog } = holdout(items, 'weave', CFG.holdEvery);
const quiz = makeQuiz(backlog, { seed: CFG.quizSeed, perKind: CFG.perKind, other: otherText });
log(`corpus ${backlog.length} notes · ${quiz.length} questions · sha ${sha(corpus).slice(0, 16)}`);
const shared = buildStore(backlog, { mode: 'pq', k: CFG.pqK, iters: CFG.pqIters, seed: 1 });
const codebook = shared.model;

const dealTo = (n, L) => Math.abs(parseInt(sha('leaf:' + n.id).slice(0, 8), 16)) % L;
const sample = (arr, n) => (arr.length <= n ? arr : Array.from({ length: n }, (_, i) => arr[Math.floor(i * arr.length / n)]));

/** build the fold: a store at every leaf over its own shard, and a router at every branch over a sample of its subtree */
function buildFold(d) {
  const L = F.leaves(d);
  const shards = Array.from({ length: L }, () => []);
  for (const n of backlog) shards[dealTo(n, L)].push(n);
  const leaf = shards.map((s) => (s.length ? buildStore(s, { mode: 'pq', model: codebook, rerank: CFG.rerank }) : null));
  // routers, built bottom-up: level d-1 .. 0. A router at level k covers a contiguous block of leaves.
  const routers = [];
  for (let k = d; k >= 0; k--) {
    const width = k === 0 ? 8 : Math.pow(F.BRANCH, 0);
    const blocks = k === 0 ? 8 : 8 * Math.pow(F.BRANCH, k);   // how many routers sit at this level
    const span = L / blocks;
    const row = Array.from({ length: blocks }, (_, b) => {
      const notes = shards.slice(b * span, (b + 1) * span).flat();
      return notes.length ? buildStore(sample(notes, CFG.routerSample), { mode: 'pq', model: codebook, rerank: 0 }) : null;
    });
    routers[k] = row;
  }
  return { d, L, leaf, routers, built: leaf.filter(Boolean).length, routerCount: routers.flat().filter(Boolean).length };
}

/** one question descends the fold: eight at the top, nine at each level below, and the leaf answers */
function askFold(fold, q) {
  const d = fold.d;
  let replies = 0;
  const r = F.descend(d, (k, width, route) => {
    // the candidates at this level are the branches under the route so far
    const span = fold.L / (k === 0 ? 8 : 8 * Math.pow(F.BRANCH, k));
    let base = 0;
    for (let i = 0; i < route.length; i++) base += route[i] * (fold.L / (i === 0 ? 8 : 8 * Math.pow(F.BRANCH, i)));
    let best = -1, bestScore = -Infinity;
    for (let c = 0; c < width; c++) {
      const idx = Math.floor((base + c * span) / span);
      const node = fold.routers[k] && fold.routers[k][idx];
      if (!node) continue;
      const a = storeAsk(node, q.q, { minCoverage: 0 });
      const score = a && !a.refused ? a.coverage : -1;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return { pick: best < 0 ? 0 : best, replies: width };
  });
  replies = r ? r.replies : 0;
  const li = r && Number.isInteger(r.leaf) ? r.leaf : 0;
  const node = fold.leaf[li];
  if (!node) return { refused: true, id: -1, replies };
  const a = storeAsk(node, q.q);
  return a.refused ? { refused: true, id: -1, replies: replies + 1 } : { refused: false, id: a.id, replies: replies + 1 };
}

// ---- measure every depth in ONE process, counters read at each phase boundary --------------------------------
const meter = await RAPL.open();
await meter.read();
const readCost = await meter.cost();
const out = { v: 'konomi-energy-proof/fold-1', at: new Date().toISOString(), cfg: CFG,
  corpus: { sha256: sha(corpus), notes: backlog.length, topics: topics.length, books: books.map((b) => b.pg) },
  questions: quiz.length, readCostWh: readCost ? readCost.wh : null, curve: [] };

for (const d of CFG.depths) {
  const s0 = await meter.read();
  const t0 = Date.now();
  const fold = buildFold(d);
  const s1 = await meter.read();
  const setupMs = Date.now() - t0;
  if (CFG.probe) {
    log(`  depth ${d}: ${fold.L} leaves (${fold.built} holding notes), ${fold.routerCount} routers · setup ${(setupMs / 1000).toFixed(1)}s · ${RAPL.span(s0, s1).wh.toFixed(5)} Wh`);
    out.curve.push({ depth: d, leaves: fold.L, setupMs, probe: true });
    continue;
  }
  const w0 = await meter.read();
  const tw = Date.now();
  let right = 0, refusedRight = 0, answerable = 0, refusable = 0, replies = 0;
  for (const q of quiz) {
    const a = askFold(fold, q);
    replies += a.replies;
    if (q.id >= 0) { answerable++; if (!a.refused && a.id === q.id) right++; } else { refusable++; if (a.refused) refusedRight++; }
  }
  const w1 = await meter.read();
  const workMs = Date.now() - tw;
  const e = RAPL.span(w0, w1), se = RAPL.span(s0, s1);
  const row = { depth: d, leaves: fold.L, leavesHolding: fold.built, routers: fold.routerCount,
    notesPerLeaf: backlog.length / fold.L, repliesPerQuestion: replies / quiz.length,
    modelReplies: F.repliesPerQuestion(d) + 1,
    questions: quiz.length, answerable, refusable, right, refusedRight,
    recall: answerable ? right / answerable : null, refuseRate: refusable ? refusedRight / refusable : null,
    setupMs, setupWh: se ? se.wh : null, workMs, workWh: e ? e.wh : null, meanW: e ? e.meanW : null,
    whPerThousand: e ? (e.wh / quiz.length) * 1000 : null };
  out.curve.push(row);
  log(`  depth ${d}: ${String(fold.L).padStart(4)} leaves · ${row.notesPerLeaf.toFixed(1)} notes each · ${row.repliesPerQuestion.toFixed(0)} replies/q · recall ${row.recall.toFixed(3)} · work ${(workMs / 1000).toFixed(1)}s ${row.workWh.toFixed(5)} Wh = ${row.whPerThousand.toFixed(4)} Wh/1k`);
}
meter.close();
if (CFG.out) { mkdirSync(dirname(CFG.out), { recursive: true }); writeFileSync(CFG.out, JSON.stringify(out, null, 1)); }
setTimeout(() => process.exit(0), 300);
