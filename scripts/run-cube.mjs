// run-cube.mjs — the measured workload. A fixed corpus of public-domain books nobody trained on, a fixed quiz,
// and a grounded answer for every question: the mesh either quotes the note that answers it or refuses.
//
// One unit of work = one grounded answer.
//
// Modes, all on the same eight vertex nodes and the same quiz:
//   omega   the nine-node cube: eight vertices answer, the centre reads all eight in one hop and decides
//   ring    the same eight vertices, three rounds of neighbour exchange, no centre
//   alone   the asked vertex answers from its own share alone - no exchange, no centre
//   single  the whole corpus on one node, no mesh at all (the reference point)
//
// --quiz 0 does the setup and answers nothing, so the energy of the setup can be subtracted from the energy of
// the run and what is left is the energy of the work itself.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const V = join(HERE, '..', 'vendor', 'organs', 'konomi-mesh');
const imp = (...p) => import(pathToFileURL(join(...p)).href);
// WEAVE_BOOKS points at the public-domain book texts the corpus is cut from (Project Gutenberg .txt files,
// named pg<number>.txt). Set it to wherever you keep them; it defaults to ./books beside this repository.
process.env.WEAVE_BOOKS = process.env.WEAVE_BOOKS || join(HERE, '..', 'books');

const { pickBooks, corpusText } = await imp(V, 'tools', 'corpus.mjs');
const { parseCorpus, holdout } = await imp(V, 'src', 'text.mjs');
const { buildStore, ask: storeAsk } = await imp(V, 'src', 'store.mjs');
const { makeQuiz, grade } = await imp(V, 'src', 'quiz.mjs');
const MESH = await imp(V, 'src', 'mesh.mjs');
const P = await imp(V, 'src', 'peer.mjs');
const CUBE = await imp(HERE, '..', 'kernel', 'cube.mjs');

const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CFG = {
  mode: opt('--mode', 'omega'), rounds: +opt('--rounds', 3), bin: opt('--bin', 'seal'),
  books: +opt('--books', 6), perBook: +opt('--per', 140), minParas: 100,
  perKind: +opt('--quiz', 20), corpusSeed: 11, quizSeed: 7, holdEvery: 3, pqK: 128, pqIters: 8, rerank: 64,
  out: opt('--out', ''),
};
const sha = (s) => createHash('sha256').update(s).digest('hex');
const t0 = Date.now();

// ---- the corpus: sealed-bin books, nothing trained on them -----------------------------------------------
const index = JSON.parse(readFileSync(join(V, 'data', 'books-index.json'), 'utf8'));
const books = pickBooks(index, CFG.bin, 'energy-seal', CFG.books, CFG.minParas);
const otherBooks = pickBooks(index, CFG.bin === 'seal' ? 'dev' : 'seal', 'energy-other', 2, CFG.minParas);
const corpus = corpusText(books, CFG.perBook, CFG.corpusSeed);
const otherText = corpusText(otherBooks, 40, 77);
const { topics, items } = parseCorpus(corpus);
const { read: backlog, held } = holdout(items, 'weave', CFG.holdEvery);
const K = topics.length;
const model = JSON.parse(readFileSync(join(V, 'data', 'models', 'weave-text.json'), 'utf8'));

// ---- setup: the shared codebook, then the eight vertices --------------------------------------------------
const shared = buildStore(backlog, { mode: 'pq', k: CFG.pqK, iters: CFG.pqIters, seed: 1, rerank: CFG.rerank });
const codebook = shared.model;
let nodes = null, single = null;
if (CFG.mode === 'single') {
  single = shared;
} else {
  const shards = MESH.split(backlog, CUBE.VERTICES, 0);
  nodes = shards.map((s, i) => MESH.makeNode(i, s, { K, model: codebook, seed: 1, rerank: CFG.rerank }));
  if (nodes.some((n) => !n)) throw new Error('a vertex got nothing to hold - raise --books or --per');
}
const tSetup = Date.now();

// ---- the work: one grounded answer per question -------------------------------------------------------------
const quiz = CFG.perKind > 0 ? makeQuiz(backlog, { seed: CFG.quizSeed, perKind: CFG.perKind, other: otherText }) : [];
const answers = [];
let wire = 0, omegaCalls = 0, vertexCalls = 0;
for (const q of quiz) {
  if (CFG.mode === 'single') {
    const r = storeAsk(single, q.q);
    answers.push(r.refused ? { refused: true, id: -1 } : { refused: false, id: r.id, quote: r.quote });
    continue;
  }
  const asked = CUBE.VERTICES > 0 ? (Math.abs(parseInt(sha(q.q).slice(0, 8), 16)) % CUBE.VERTICES) : 0;
  if (CFG.mode === 'alone') {
    const rep = MESH.reply(nodes[asked], q.q); vertexCalls++;
    answers.push(rep.id < 0 ? { refused: true, id: -1 } : { refused: false, id: rep.id, quote: rep.quote });
    continue;
  }
  // every vertex answers from its own share; only the meaning goes on the wire
  const reps = nodes.map((n, i) => { vertexCalls++; const r = MESH.reply(n, q.q); return { ...r.meaning, id: r.id, coverage: r.coverage, quote: r.quote, from: i }; });
  if (CFG.mode === 'omega') {
    const g = CUBE.omegaView(reps); omegaCalls++; wire += g.messages;
    answers.push(g.refused ? { refused: true, id: -1 } : { refused: false, id: g.id, quote: reps[g.from] ? reps[g.from].quote : '' });
  } else {
    const ex = CUBE.exchange(reps, CFG.rounds); wire += ex.messages;
    const g = CUBE.ringView(ex, asked);
    answers.push(g.refused ? { refused: true, id: -1 } : { refused: false, id: g.id, quote: reps[g.from] ? reps[g.from].quote : '' });
  }
}
const tWork = Date.now();

// ---- the grade -------------------------------------------------------------------------------------------
const g = CFG.perKind > 0 ? grade(quiz, answers) : null;
const answered = quiz.filter((q) => q.id >= 0).length, refusals = quiz.length - answered;
let right = 0, refusedRight = 0;
quiz.forEach((q, i) => { const a = answers[i]; if (q.id >= 0) { if (a && !a.refused && a.id === q.id) right++; } else if (a && a.refused) refusedRight++; });

const out = {
  v: 'konomi-energy-proof/run-1', mode: CFG.mode, rounds: CFG.rounds, at: new Date().toISOString(), cfg: CFG,
  corpus: { sha256: sha(corpus), books: books.map((b) => b.pg), topics: K, backlog: backlog.length, held: held.length, chars: backlog.reduce((s, x) => s + x.text.length, 0) },
  model: sha(JSON.stringify(model)),
  work: { questions: quiz.length, answerable: answered, refusable: refusals, right, refusedRight,
    recall: answered ? right / answered : null, refuseRate: refusals ? refusedRight / refusals : null,
    units: quiz.length },
  mesh: { vertices: nodes ? nodes.length : 0, omega: CFG.mode === 'omega', vertexCalls, omegaCalls,
    wireMessages: wire, wirePerQuestion: quiz.length ? wire / quiz.length : 0,
    modelWire: CUBE.wireMessages(CFG.mode, CFG.rounds), hops: CFG.mode === 'omega' ? 1 : (CFG.mode === 'ring' ? CFG.rounds : 0),
    saturated: CFG.mode === 'ring' ? CUBE.saturated(CFG.rounds) : null,
    shardSizes: nodes ? nodes.map((n) => n.n) : null },
  ms: { setup: tSetup - t0, work: tWork - tSetup, total: tWork - t0 },
  grade: g,
};
if (CFG.out) { mkdirSync(dirname(CFG.out), { recursive: true }); writeFileSync(CFG.out, JSON.stringify(out, null, 1)); }
console.log(`[run] ${CFG.mode} rounds=${CFG.rounds} q=${quiz.length} recall=${out.work.recall === null ? '-' : out.work.recall.toFixed(3)} refuse=${out.work.refuseRate === null ? '-' : out.work.refuseRate.toFixed(3)} wire=${wire} setup=${out.ms.setup}ms work=${out.ms.work}ms`);
