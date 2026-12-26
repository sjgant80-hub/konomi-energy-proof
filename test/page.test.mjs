import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { check } from '../vendor/house/standard.mjs';
const ROOT = join(import.meta.dirname, '..');
const CREDIT_KONOMI = 'Powered by the Konomi architecture, created by Thomas Frumkin.';
const CREDIT_DSI = 'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.';

test('the page is built and passes the house ship gate', () => {
  const p = join(ROOT, 'index.html');
  assert.ok(existsSync(p), 'index.html is not built - run node scripts/make-page.mjs');
  const html = readFileSync(p, 'utf8');
  const r = check(html);
  const failed = r.rules.filter((x) => !x.pass);
  assert.deepEqual(failed.map((x) => `${x.id}: ${x.why}`), [], 'the page must pass every house rule');
  assert.equal(r.pass, true);
});

test('both credits are on the page, verbatim, in the footer and in the about text', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const footer = html.slice(html.indexOf('<footer'));
  const about = html.slice(html.indexOf('id="blueprint"'), html.indexOf('<footer'));
  for (const [name, credit] of [['Konomi', CREDIT_KONOMI], ['DSI/GEP', CREDIT_DSI]]) {
    assert.ok(footer.includes(credit), `${name} credit is missing from the footer`);
    assert.ok(about.includes(credit), `${name} credit is missing from the about/blueprint section`);
  }
});

test('nothing private and no price is on the page', () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const body = html.slice(html.search(/<body[\s>]/i)).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  // the private frame's own words are built here from their letters, so this public file does not carry them either
  const parts = [[0x3ba], [0x3c6], [0x25ca], [98, 108, 111, 111, 109], [112, 114, 105, 109, 111, 114, 105, 97, 108],
    [107, 111, 110, 111, 109, 105, 102, 121], [115, 105, 100, 105, 100, 121], [119, 105, 115, 112], [116, 111, 114, 117, 115]];
  for (const codes of parts) {
    const bad = String.fromCharCode(...codes);
    assert.ok(!body.toLowerCase().includes(bad), `the private frame leaked onto the page: ${codes.length} characters beginning ${codes[0]}`);
  }
  assert.ok(!/[£$€]\s?\d[\d,.]*\s*(?:\/|per|a|each)\s*(?:seat|user|month|mo\b|year|yr\b|licen[cs]e)/i.test(body.replace(/<[^>]+>/g, ' ')),
    'a price of our own is on the page');
});

test('every figure baked into the page is the one the recorded run gives, byte for byte', async () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const R = JSON.parse(readFileSync(join(ROOT, 'data', 'result.json'), 'utf8').replace(/^\uFEFF/, ''));
  const RENDER = await import('../page/render.mjs');
  // the page is served with the figures in it, and the browser works the same figures out again from the same
  // file with these same functions. If a figure had been typed in by hand, it would not match.
  for (const [name, html_] of [['receipts', RENDER.receiptsHtml(R)], ['claimStack', RENDER.claimStackHtml(R)]]) {
    assert.ok(html.includes(html_), `the baked ${name} is not what the recorded run gives`);
  }
  assert.ok(html.includes(RENDER.facetText(R)), 'the baked headline is not what the recorded run gives');
  assert.ok(html.includes("fetch('data/result.json'"), 'the page must read the recorded run in the browser too');
  // and the renderers must actually be carried in the page, or the browser could not re-derive anything
  assert.ok(html.includes('receiptsHtml'), 'the renderers are not carried in the page');
});

test('a red claim is shown as red, not quietly dropped', async () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const R = JSON.parse(readFileSync(join(ROOT, 'data', 'result.json'), 'utf8').replace(/^\uFEFF/, ''));
  const reds = Object.keys(R.verdicts).filter((k) => !R.verdicts[k]);
  for (const k of reds) {
    assert.ok(html.includes(`<div class="d">${k}</div>`), `${k} is missing from the page`);
  }
  if (reds.length) assert.ok(/red \u00b7 kept|red &middot; kept|red · kept/.test(html), 'a red claim must be shown as red on the page');
});
