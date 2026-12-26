// vertex.mjs — ONE vertex of the cube, as its own operating-system process.
// It loads only its own share of the notes, builds its own femto brain and its own recall store, and talks to the
// rest of the cube over its pipes in line-delimited JSON. It never sees another vertex's notes.
//   {t:'ask', qid, q}            -> {t:'best', qid, best}        answer from my share alone
//   {t:'merge', qid, from:[...]} -> {t:'best', qid, best}        merge what my neighbours hold into what I hold
//   {t:'quote', qid}             -> {t:'quote', qid, quote}      hand over the note itself
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const V = join(HERE, '..', 'vendor', 'organs', 'konomi-mesh');
const imp = (...p) => import(pathToFileURL(join(...p)).href);
const MESH = await imp(V, 'src', 'mesh.mjs');
const CUBE = await imp(HERE, '..', 'kernel', 'cube.mjs');

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const me = +arg('--i', '0');
const shard = JSON.parse(readFileSync(arg('--shard'), 'utf8'));
const cbRaw = JSON.parse(readFileSync(arg('--codebook'), 'utf8'));
const codebook = { shape: cbRaw.shape, books: cbRaw.books.map((b64) => { const buf = Buffer.from(b64, 'base64'); return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4); }) };
const K = +arg('--k', '6');
const node = MESH.makeNode(me, shard.items, { K, model: codebook, seed: 1, rerank: +arg('--rerank', '64') });
if (!node) { process.stdout.write(JSON.stringify({ t: 'fail', i: me }) + '\n'); process.exit(1); }

let held = null;                        // what this vertex currently holds for the question in flight
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n');
say({ t: 'ready', i: me, addr: CUBE.addr(me), neighbours: CUBE.neighbours(me), notes: shard.items.length, bytes: node.bytes });

createInterface({ input: process.stdin }).on('line', (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.t === 'ask') {
    const r = MESH.reply(node, m.q);
    held = { ...r.meaning, id: r.id, coverage: r.coverage, from: me };
    say({ t: 'best', qid: m.qid, i: me, best: held });
  } else if (m.t === 'merge') {
    for (const b of (m.from || [])) held = CUBE.betterOf(held, b);
    say({ t: 'best', qid: m.qid, i: me, best: held });
  } else if (m.t === 'quote') {
    const r = held && held.id >= 0 ? MESH.reply(node, m.q) : null;
    say({ t: 'quote', qid: m.qid, i: me, quote: r && r.id === held.id ? r.quote : '' });
  } else if (m.t === 'bye') { process.exit(0); }
});
