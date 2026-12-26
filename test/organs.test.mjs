import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const ROOT = join(import.meta.dirname, '..');
const V = join(ROOT, 'vendor', 'organs', 'konomi-mesh');
const src = JSON.parse(readFileSync(join(V, 'SOURCE.json'), 'utf8'));

test('every organ carried here is konomi-mesh\'s own file, byte for byte', () => {
  const names = Object.keys(src.files);
  assert.ok(names.length >= 30, `expected the whole closure, got ${names.length}`);
  for (const [rel, pin] of Object.entries(src.files)) {
    const p = join(V, rel);
    assert.ok(existsSync(p), `${rel} is missing`);
    const buf = readFileSync(p);
    assert.equal(buf.length, pin.bytes, `${rel} is a different length`);
    assert.equal(createHash('sha256').update(buf).digest('hex'), pin.sha256, `${rel} does not match its pin`);
  }
});

test('the organ names its source, so what is carried can be traced back', () => {
  assert.equal(src.organ, 'konomi-mesh');
  assert.match(src.repo, /^https:\/\/github\.com\//);
  assert.ok(src.files['src/mesh.mjs'], 'the mesh itself is carried');
  assert.ok(src.files['src/store.mjs'] && src.files['src/quiz.mjs'] && src.files['src/tiny.mjs']);
  assert.ok(src.files['data/models/weave-text.json'], 'the model the nodes read is carried and pinned');
});

test('the house kit and LIGHT are present as vendored files', () => {
  for (const f of ['vendor/house/house.css', 'vendor/house/crystal.js', 'vendor/house/house.js', 'vendor/house/standard.mjs'])
    assert.ok(existsSync(join(ROOT, f)), `${f} is missing`);
  assert.ok(existsSync(join(ROOT, 'vendor/light/codec.mjs')), 'LIGHT is missing');
});
