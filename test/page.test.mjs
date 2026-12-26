import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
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
  const D = existsSync(join(ROOT, 'data', 'fold.json'))
    ? JSON.parse(readFileSync(join(ROOT, 'data', 'fold.json'), 'utf8').replace(/^\uFEFF/, '')) : null;
  // the page is served with the figures in it, and the browser works the same figures out again from the same
  // files with these same functions. If a figure had been typed in by hand, it would not match.
  const baked = [['receipts', RENDER.receiptsHtml(R)], ['claimStack', RENDER.claimStackHtml(R)]];
  if (D) baked.push(['foldIn', RENDER.foldHtml(D)], ['foldClaims', RENDER.foldClaimsHtml(D)]);
  for (const [name, html_] of baked) {
    assert.ok(html.includes(html_), `the baked ${name} is not what the recorded run gives`);
  }
  assert.ok(html.includes(RENDER.facetText(R, D)), 'the baked headline is not what the recorded run gives');
  assert.ok(html.includes("fetch('data/result.json'"), 'the page must read the recorded run in the browser too');
  // and the renderers must actually be carried in the page, or the browser could not re-derive anything
  assert.ok(html.includes('receiptsHtml'), 'the renderers are not carried in the page');
});

test('the failed prediction is on the page, with its number, not quietly dropped', async () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const D = JSON.parse(readFileSync(join(ROOT, 'data', 'fold.json'), 'utf8').replace(/^\uFEFF/, ''));
  assert.ok(html.includes('It did not.'), 'the page must say plainly that the prediction failed');
  assert.ok(html.includes(String(D.prediction.target)), 'the predicted figure must be on the page');
  for (const k of Object.keys(D.verdicts)) assert.ok(html.includes(`<div class="d">${k}</div>`), `${k} is missing from the page`);
  // the measured steps themselves, every one, so the failure is shown and not just described
  for (const s of D.F1.raw.steps) {
    const r = s.ratio >= 1 ? s.ratio.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : null;
    if (r) assert.ok(html.includes(r), `the measured step ${s.from}->${s.to} (${r}) is not on the page`);
  }
  assert.ok(/not tested/.test(html), 'a claim that could not be tested must say so, not read as a pass');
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

test('the page\'s own script parses: the whole inlined bundle is valid JavaScript', () => {
  // The ship gate reads HTML and the baked-figure test reads text; neither notices a page whose script never runs.
  // This caught a real one: a patch spliced a second declaration into an existing `const ready = ...`, the module
  // failed to parse, and every control on the page sat at "Sealing now" while the baked figures looked perfect.
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const a = html.indexOf('<script type="module">');
  assert.ok(a > 0, 'the page carries a module script');
  const js = html.slice(a + '<script type="module">'.length, html.lastIndexOf('</script>'));
  assert.ok(js.length > 10000, 'the kernels are inlined into it');
  const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: js, encoding: 'utf8' });
  assert.equal(r.status, 0, `the page's script does not parse:\n${(r.stderr || '').split('\n').slice(0, 6).join('\n')}`);
  // a duplicate top-level declaration is exactly what --check reports, so the parse above is the whole guard:
  // "Identifier 'ready' has already been declared" is the error this test was written for.
});

test('the page boots without throwing, and fills every control from the recorded run', async () => {
  // a real browser-free boot: the page's functions are exercised against the real recorded run
  const R = JSON.parse(readFileSync(join(ROOT, 'data', 'result.json'), 'utf8').replace(/^\uFEFF/, ''));
  const RENDER = await import('../page/render.mjs');
  const EN = await import('../kernel/energy.mjs');
  const RC = await import('../kernel/receipt.mjs');
  // every field the page reaches for must be there
  assert.ok(Number.isFinite(R.ratio.sovereignWhPerThousand) && Number.isFinite(R.ratio.rentedWhPerThousand));
  assert.ok(Number.isFinite(R.ratio.times) && Number.isFinite(R.ratio.timesPerCorrect));
  assert.ok(R.E1.rows.length && Number.isFinite(R.E1.rows[0].fromEnergy));
  assert.ok(R.E5.ladder.length === 3 && R.E5.ladder.every((l) => Number.isFinite(l.recall)));
  assert.ok(Number.isFinite(R.modes.omega.workWh.wh) && Number.isFinite(R.modes.alone.recall));
  assert.ok(Number.isFinite(R.idleW.mean) && Number.isFinite(R.E2.aboveIdleWhPerThousand));
  assert.ok(R.E3.energyResolvability && Number.isFinite(R.E3.energyResolvability.sigmas));
  assert.ok(R.secondary.measured && Number.isFinite(R.secondary.observer.resolvability.sigmas));
  assert.ok(R.cheapest && R.cheapest.paths.length >= 3);
  // the renderers and the re-judge path run clean on it
  for (const f of [RENDER.facetText, RENDER.receiptsHtml, RENDER.claimStackHtml, RENDER.againstUsHtml]) {
    const out = f(R);
    assert.ok(typeof out === 'string' && out.length > 0);
    assert.ok(!/undefined|NaN|\[object/.test(out), `a renderer produced an unfinished value: ${String(out).match(/.{0,60}(undefined|NaN|\[object).{0,30}/)}`);
  }
  const o = EN.costOfObserver({ whPerThousand: R.E3.withOmega.whPerThousand, wirePerQuestion: R.E3.withOmega.wire, recall: R.E3.withOmega.recall },
    { whPerThousand: R.E3.withoutOmega.whPerThousand, wirePerQuestion: R.E3.withoutOmega.wire, recall: R.E3.withoutOmega.recall });
  assert.ok(Number.isFinite(o.energyRatio) && Number.isFinite(o.wireRatio));
  const best = RC.cheaperPath([{ name: 'own', whPerThousand: R.ratio.sovereignWhPerThousand, recall: R.ratio.sovereignRecall },
    { name: 'rented', whPerThousand: R.ratio.rentedWhPerThousand, recall: R.ratio.rentedRecall }]);
  assert.equal(best.best, 'own');
});
