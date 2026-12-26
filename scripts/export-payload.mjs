// export-payload.mjs — write out the EXACT notes and questions the sovereign cube answered, so the rented GPU
// answers the same corpus with the same questions and is graded by the same test. Same seeds, same organ, same
// sealed bin: the payload is derived, not re-chosen.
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
const { makeQuiz } = await imp(V, 'src', 'quiz.mjs');
const seal = JSON.parse(readFileSync(join(HERE, '..', 'SEAL.json'), 'utf8')).workload;
const sha = (s) => createHash('sha256').update(s).digest('hex');

const index = JSON.parse(readFileSync(join(V, 'data', 'books-index.json'), 'utf8'));
const books = pickBooks(index, seal.bin, 'energy-seal', seal.books, seal.minParas);
const otherBooks = pickBooks(index, seal.bin === 'seal' ? 'dev' : 'seal', 'energy-other', 2, seal.minParas);
const corpus = corpusText(books, seal.perBook, seal.corpusSeed);
const otherText = corpusText(otherBooks, 40, 77);
const { items } = parseCorpus(corpus);
const { read: backlog } = holdout(items, 'weave', seal.holdEvery);
const quiz = makeQuiz(backlog, { seed: seal.quizSeed, perKind: seal.perKind, other: otherText });
const out = {
  v: 'konomi-energy-proof/payload-1', at: new Date().toISOString(),
  corpusSha256: sha(corpus), books: books.map((b) => b.pg), seal: seal,
  notes: backlog.map((x) => ({ id: x.id, topic: x.topic, text: x.text })),
  questions: quiz.map((q, i) => ({ qid: i, kind: q.kind, q: q.q, id: q.id, topic: q.topic })),
};
mkdirSync(join(HERE, '..', 'data'), { recursive: true });
const file = join(HERE, '..', 'data', 'payload.json');
writeFileSync(file, JSON.stringify(out));
console.log(`payload: ${out.notes.length} notes, ${out.questions.length} questions, corpus ${out.corpusSha256.slice(0, 16)}…, ${(readFileSync(file).length / 1024).toFixed(0)} KB`);
