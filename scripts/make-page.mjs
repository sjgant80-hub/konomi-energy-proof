// make-page.mjs — build index.html: the house kit's stylesheet and motion, this build's own kernels, and the page's
// logic, all inlined so the page is one file that works offline. No number is written in: the page reads the
// recorded run and works every figure out in the browser.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// the kernels the page re-derives with, as modules in one scope
const KERNELS = [
  ['CRYSTAL', 'vendor/house/crystal.js'],
  ['HOUSE', 'vendor/house/house.js'],
  ['EN', 'kernel/energy.mjs'],
  ['RC', 'kernel/receipt.mjs'],
  ['RENDER', 'page/render.mjs'],
];
const inline = (name, file) => {
  const src = read(file)
    .replace(/^\s*import[^;]+;\s*$/gm, '')
    .replace(/^export\s+default\s+/gm, `const __default_${name} = `)
    .replace(/^export\s+/gm, '');
  const names = [...read(file).matchAll(/^export\s+(?:const|function|let)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
  return `// ---- ${file} ----\nconst ${name} = (() => {\n${src}\nreturn { ${names.join(', ')} };\n})();`;
};

let page = read('page/template.html');
page = page.replace('/*HOUSE_CSS*/', read('vendor/house/house.css'));
const blocks = [];
for (const [name, file] of KERNELS) blocks.push(inline(name, file));
page = page.replace('/*KERNELS*/', blocks.join('\n\n'));
page = page.replace('/*APP*/', read('page/app.js'));

// bake: the receipts and the verdicts are written into the page itself, so a visitor is served the figures and the
// house ship gate can see them. The browser then works the same figures out again from data/result.json with the
// same functions; if the two ever differed, the page would say so on screen.
const RESULT = join(ROOT, 'data', 'result.json');
if (existsSync(RESULT)) {
  const R = JSON.parse(readFileSync(RESULT, 'utf8').replace(/^\uFEFF/, ''));
  const RENDER = await import(pathToFileURL(join(ROOT, 'page', 'render.mjs')).href);
  const bake = (id, html) => {
    const open = page.indexOf(`id="${id}"`);
    if (open < 0) throw new Error(`no element with id ${id}`);
    const gt = page.indexOf('>', open), close = page.indexOf('</', gt);
    page = page.slice(0, gt + 1) + html + page.slice(close);
  };
  const FOLDFILE = join(ROOT, 'data', 'fold.json');
  const D = existsSync(FOLDFILE) ? JSON.parse(readFileSync(FOLDFILE, 'utf8').replace(/^\uFEFF/, '')) : null;
  bake('receipts', RENDER.receiptsHtml(R));
  bake('claimStack', RENDER.claimStackHtml(R));
  bake('facet', RENDER.facetText(R, D));
  if (D) { bake('foldIn', RENDER.foldHtml(D)); bake('foldClaims', RENDER.foldClaimsHtml(D)); }
  console.log(`baked: receipts, claimStack, facet${D ? ', foldIn, foldClaims' : ''}`);
}
writeFileSync(join(ROOT, 'index.html'), page);
console.log(`index.html written · ${(page.length / 1024).toFixed(0)} KB · ${page.split(/\s+/).length} tokens`);
