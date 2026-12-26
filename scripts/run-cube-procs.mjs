// run-cube-procs.mjs — the nine-node cube as NINE REAL PROCESSES: eight vertices, each its own OS process holding
// only its own share, and the centre (this process) when the mode asks for one.
//
//   omega   each vertex answers; all eight messages arrive at the centre in ONE hop; the centre decides
//   ring    each vertex answers; the centre relays nothing but the wire - the vertices merge their three
//           neighbours' messages themselves, three rounds, and the asked vertex reports. No centre decides.
//   alone   only the asked vertex answers, from its own share
//
// --quiz 0 sets the cube up and answers nothing, so the setup's energy can be subtracted.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
const HERE = dirname(fileURLToPath(import.meta.url));
const V = join(HERE, '..', 'vendor', 'organs', 'konomi-mesh');
const imp = (...p) => import(pathToFileURL(join(...p)).href);
// WEAVE_BOOKS points at the public-domain book texts the corpus is cut from (Project Gutenberg .txt files,
// named pg<number>.txt). Set it to wherever you keep them; it defaults to ./books beside this repository.
process.env.WEAVE_BOOKS = process.env.WEAVE_BOOKS || join(HERE, '..', 'books');
const { pickBooks, corpusText } = await imp(V, 'tools', 'corpus.mjs');
const { parseCorpus, holdout } = await imp(V, 'src', 'text.mjs');
const { buildStore } = await imp(V, 'src', 'store.mjs');
const { makeQuiz } = await imp(V, 'src', 'quiz.mjs');
const MESH = await imp(V, 'src', 'mesh.mjs');
const CUBE = await imp(HERE, '..', 'kernel', 'cube.mjs');

const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const CFG = { mode: opt('--mode', 'omega'), rounds: +opt('--rounds', 3), bin: opt('--bin', 'seal'),
  books: +opt('--books', 6), perBook: +opt('--per', 140), minParas: 100, perKind: +opt('--quiz', 20),
  corpusSeed: 11, quizSeed: 7, holdEvery: 3, pqK: 128, pqIters: 8, rerank: 64, out: opt('--out', ''),
  // --repeat N puts the same sealed quiz through the cube N times over. It changes no question and no answer; it
  // only makes the work phase long enough that subtracting the setup does not drown the figure in the machine's
  // idle noise. Added AFTER the seal, so a run using it is a SECONDARY measurement and never the primary result.
  repeat: Math.max(1, +opt('--repeat', '1')) };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const t0 = Date.now();

const index = JSON.parse(readFileSync(join(V, 'data', 'books-index.json'), 'utf8'));
const books = pickBooks(index, CFG.bin, 'energy-seal', CFG.books, CFG.minParas);
const otherBooks = pickBooks(index, CFG.bin === 'seal' ? 'dev' : 'seal', 'energy-other', 2, CFG.minParas);
const corpus = corpusText(books, CFG.perBook, CFG.corpusSeed);
const otherText = corpusText(otherBooks, 40, 77);
const { topics, items } = parseCorpus(corpus);
const { read: backlog, held } = holdout(items, 'weave', CFG.holdEvery);
const K = topics.length;
const shared = buildStore(backlog, { mode: 'pq', k: CFG.pqK, iters: CFG.pqIters, seed: 1, rerank: CFG.rerank });

// hand each vertex its own share on disk - nothing else of the corpus reaches it
const dir = join(tmpdir(), 'kep-' + process.pid);
mkdirSync(dir, { recursive: true });
const cbFile = join(dir, 'codebook.json');
writeFileSync(cbFile, JSON.stringify({ shape: shared.model.shape,
  books: shared.model.books.map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength).toString('base64')) }));
const shards = MESH.split(backlog, CUBE.VERTICES, 0);
shards.forEach((s, i) => writeFileSync(join(dir, `shard${i}.json`), JSON.stringify({ i, items: s })));

const procs = [], pending = new Map(), ready = [];
let readyResolve; const readyPromise = new Promise((r) => { readyResolve = r; });
const checkReady = () => { if (ready.filter(Boolean).length === CUBE.VERTICES) readyResolve(); };
for (let i = 0; i < CUBE.VERTICES; i++) {
  const p = spawn(process.execPath, [join(HERE, 'vertex.mjs'), '--i', String(i), '--shard', join(dir, `shard${i}.json`), '--codebook', cbFile, '--k', String(K), '--rerank', String(CFG.rerank)], { stdio: ['pipe', 'pipe', 'inherit'] });
  procs.push(p);
  createInterface({ input: p.stdout }).on('line', (line) => {
    let m; try { m = JSON.parse(line); } catch { return; }
    if (m.t === 'ready') { ready[i] = m; checkReady(); return; }
    const key = m.t + ':' + m.qid + ':' + m.i; const w = pending.get(key); if (w) { pending.delete(key); w(m); }
  });
}
const waitFor = (key) => new Promise((res) => pending.set(key, res));
const send = (i, o) => procs[i].stdin.write(JSON.stringify(o) + '\n');
await readyPromise;
const tSetup = Date.now();

const quizOnce = CFG.perKind > 0 ? makeQuiz(backlog, { seed: CFG.quizSeed, perKind: CFG.perKind, other: otherText }) : [];
const quiz = CFG.repeat > 1 ? Array.from({ length: CFG.repeat }, () => quizOnce).flat() : quizOnce;
const answers = []; let wire = 0;
for (let qi = 0; qi < quiz.length; qi++) {
  const q = quiz[qi];
  const asked = Math.abs(parseInt(sha(q.q).slice(0, 8), 16)) % CUBE.VERTICES;
  if (CFG.mode === 'alone') {
    send(asked, { t: 'ask', qid: qi, q: q.q }); wire += 1;
    const r = await waitFor(`best:${qi}:${asked}`);
    answers.push(r.best && r.best.id >= 0 ? { refused: false, id: r.best.id } : { refused: true, id: -1 });
    continue;
  }
  const waits = []; for (let i = 0; i < CUBE.VERTICES; i++) { waits.push(waitFor(`best:${qi}:${i}`)); send(i, { t: 'ask', qid: qi, q: q.q }); }
  let bests = (await Promise.all(waits)).map((m) => m.best);
  wire += CUBE.VERTICES;                                   // the eight answers on the wire
  if (CFG.mode === 'omega') {
    const g = CUBE.omegaView(bests);                       // ONE hop, the centre reads all eight together
    answers.push(g.refused ? { refused: true, id: -1 } : { refused: false, id: g.id, from: g.from });
  } else {
    for (let r = 0; r < CFG.rounds; r++) {                 // real neighbour exchange, vertex to vertex
      const ws = [];
      for (let i = 0; i < CUBE.VERTICES; i++) {
        const from = CUBE.neighbours(i).map((j) => bests[j]); wire += from.length;
        ws.push(waitFor(`best:${qi}:${i}`)); send(i, { t: 'merge', qid: qi, from });
      }
      bests = (await Promise.all(ws)).map((m) => m.best);
    }
    const v = bests[asked];
    answers.push(v && v.id >= 0 ? { refused: false, id: v.id, from: v.from } : { refused: true, id: -1 });
  }
}
const tWork = Date.now();
for (const p of procs) { try { p.stdin.write(JSON.stringify({ t: 'bye' }) + '\n'); } catch {} }
await new Promise((r) => setTimeout(r, 150));
for (const p of procs) { try { p.kill(); } catch {} }
try { rmSync(dir, { recursive: true, force: true }); } catch {}

const answerable = quiz.filter((q) => q.id >= 0).length, refusable = quiz.length - answerable;
let right = 0, refusedRight = 0;
quiz.forEach((q, i) => { const a = answers[i]; if (q.id >= 0) { if (a && !a.refused && a.id === q.id) right++; } else if (a && a.refused) refusedRight++; });
const out = { v: 'konomi-energy-proof/procs-1', mode: CFG.mode, rounds: CFG.rounds, at: new Date().toISOString(), cfg: CFG,
  processes: { vertices: CUBE.VERTICES, omega: CFG.mode === 'omega' ? 1 : 0, total: CUBE.VERTICES + (CFG.mode === 'omega' ? 1 : 0), real: true },
  corpus: { sha256: sha(corpus), books: books.map((b) => b.pg), topics: K, backlog: backlog.length, held: held.length },
  vertexReport: ready.map((m) => m && { i: m.i, addr: m.addr, neighbours: m.neighbours, notes: m.notes }),
  work: { questions: quiz.length, answerable, refusable, right, refusedRight, recall: answerable ? right / answerable : null, refuseRate: refusable ? refusedRight / refusable : null, units: quiz.length,
    quizRepeated: CFG.repeat, questionsPerPass: quizOnce.length, secondary: CFG.repeat > 1 },
  mesh: { wireMessages: wire, wirePerQuestion: quiz.length ? wire / quiz.length : 0, modelWire: CUBE.wireMessages(CFG.mode, CFG.rounds),
    hops: CFG.mode === 'omega' ? 1 : (CFG.mode === 'ring' ? CFG.rounds : 0), saturated: CFG.mode === 'ring' ? CUBE.saturated(CFG.rounds) : null },
  ms: { setup: tSetup - t0, work: tWork - tSetup, total: tWork - t0 } };
if (CFG.out) { mkdirSync(dirname(CFG.out), { recursive: true }); writeFileSync(CFG.out, JSON.stringify(out, null, 1)); }
console.log(`[procs] ${CFG.mode} rounds=${CFG.rounds} q=${quiz.length} procs=${out.processes.total} recall=${out.work.recall === null ? '-' : out.work.recall.toFixed(3)} refuse=${out.work.refuseRate === null ? '-' : out.work.refuseRate.toFixed(3)} wire=${wire} setup=${out.ms.setup}ms work=${out.ms.work}ms`);
process.exit(0);
