// client-walk.mjs — the simulated prospective-client walkthrough, run against the PUBLISHED bytes of the page.
//   node scripts/client-walk.mjs      (fetch the live page first: see the three live-*.tmp files it reads)
//
// Five buyer personas open the page cold with their own workload, press every button, open every explainer and
// read every number; an accountant parses the exported receipt; a sceptic presses "judge it again". Anything
// missing, unreadable or unfinished is a GAP and the build is not done until there are none.
// Five buyer personas open the page cold, put their own workload in, press every button, open every explainer
// and read every number. Anything that is missing, unreadable, unanswerable or wrong is a GAP.
import { readFileSync } from 'node:fs';
const els = new Map();
const mk = (id) => ({ id, _t:'', _h:'', style:{}, dataset:{}, _listeners:{},
  classList:{add(){},remove(){},contains(){return false}},
  set textContent(v){this._t=String(v); this._h=String(v);}, get textContent(){return this._t},
  set innerHTML(v){this._h=String(v); this._t=String(v).replace(/<[^>]+>/g,' ').replace(/&pound;/g,'\u00a3').replace(/&amp;/g,'&').replace(/&times;/g,'\u00d7').replace(/\s+/g,' ').trim();}, get innerHTML(){return this._h},
  addEventListener(ev,fn){ (this._listeners[ev]=this._listeners[ev]||[]).push(fn); },
  fire(ev){ for (const fn of (this._listeners[ev]||[])) fn({target:this}); },
  appendChild(){}, querySelectorAll(){return []}, getContext(){return null},
  getBoundingClientRect(){return {width:800,height:600,top:0,left:0}}, value:'2000', click(){ this._clicked=true; } });
globalThis.document = { getElementById:(id)=>{ if(!els.has(id)) els.set(id, mk(id)); return els.get(id); },
  querySelectorAll:()=>[], querySelector:()=>null, createElement:(t)=>mk(t), addEventListener(){}, body:mk('body'), documentElement:mk('html') };
globalThis.window = { addEventListener(){}, matchMedia:()=>({matches:false,addEventListener(){}}), devicePixelRatio:1,
  requestAnimationFrame:()=>0, innerWidth:1400, innerHeight:900, scrollY:0, getComputedStyle:()=>({}) };
globalThis.IntersectionObserver = class { observe(){} disconnect(){} };
globalThis.ResizeObserver = class { observe(){} disconnect(){} };
let exported = null;
globalThis.Blob = class { constructor(parts){ this.parts = parts; } };
globalThis.URL.createObjectURL = (b) => { exported = b.parts.join(''); return 'blob:x'; };
globalThis.URL.revokeObjectURL = () => {};
globalThis.fetch = async (p) => {
  const map = { 'data/result.json':'live-result.tmp.json', 'data/seal-diff.json':'live-sealdiff.tmp.json', 'data/fold.json':'live-fold.tmp.json' };
  const f = map[String(p)] || String(p);
  return { ok:true, json: async () => JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,'')) };
};
const gaps = [];
const gap = (who, what) => gaps.push(`${who}: ${what}`);

await import('./livebundle.tmp.mjs');
await new Promise(r => setTimeout(r, 900));
const B = globalThis.window.__build;
if (!B) { console.log('GAP: the page exposes no build handle; nothing can be driven'); process.exit(1); }
const txt = (id) => (els.get(id) ? els.get(id)._t : '');

// ---- every control answers ---------------------------------------------------------------------------------
const PERSONAS = [
  ['A small-firm owner, 300 documents a day, 24.5p tariff', 300, 24.5],
  ['A CFO modelling a department, 5,000 a day, 27p', 5000, 27],
  ['A COO at scale, 40,000 a day, 19.8p', 40000, 19.8],
  ['A self-hoster, 50 a day, 31p', 50, 31],
  ['Someone typing nonsense, 0 a day, 0p', 0, 0],
];
for (const [who, docs, tariff] of PERSONAS) {
  els.get('docs').value = String(docs); els.get('tariff').value = String(tariff);
  els.get('docs').fire('input');
  const v = txt('verdict'), g = txt('gap');
  if (!v || /Sealing now/.test(v)) gap(who, 'the two columns did not fill');
  if (!g || /Sealing now/.test(g)) gap(who, 'the summary line did not fill');
  if (/undefined|NaN|Infinity|\[object/.test(v + g)) gap(who, `an unfinished value is shown: ${(v+g).match(/.{0,50}(undefined|NaN|Infinity|\[object).{0,30}/)}`);
  if (docs > 0 && !/kWh/.test(v)) gap(who, 'no energy figure in the columns');
  if (docs > 0 && !/£/.test(v)) gap(who, 'no money figure in the columns');
  console.log(`${who}\n   ${g.slice(0, 180)}`);
}

// ---- the export, as an accountant would read it -------------------------------------------------------------
els.get('docs').value = '2000'; els.get('tariff').value = '27'; els.get('docs').fire('input');
els.get('exportBtn').fire('click');
if (!exported) gap('The accountant', 'the export button produced no file');
else {
  let r = null;
  try { r = JSON.parse(exported); } catch { gap('The accountant', 'the exported receipt is not readable JSON'); }
  if (r) {
    const need = ['yours','onYourOwnMachines','onARentedCloudGpu','gapTimes','basis','measuredOn','verdicts','excluded','note'];
    for (const k of need) if (r[k] === undefined) gap('The accountant', `the receipt has no "${k}"`);
    if (r.yours && r.yours.documentsPerYear !== 730000) gap('The accountant', 'the receipt does not carry my own numbers');
    if (!r.measuredOn || !r.measuredOn.instrument) gap('The accountant', 'the receipt does not say what measured it');
    if (!r.excluded) gap('The accountant', 'the receipt does not say what is left out');
    if (JSON.stringify(r).includes('undefined')) gap('The accountant', 'the receipt contains an unfinished value');
    console.log(`\nThe accountant: receipt parses, ${Object.keys(r).length} sections, ${exported.length} bytes, carries my own ${r.yours.documentsPerYear} documents, the instrument, the verdicts and the exclusions.`);
  }
}

// ---- the sceptic presses "judge it again" -------------------------------------------------------------------
els.get('rejudge').fire('click');
const rj = txt('rejudgeOut');
if (!rj || /Press the button|Could not judge/.test(rj)) gap('The sceptic', `re-judge did not run: ${rj}`);
else if (/undefined|NaN/.test(rj)) gap('The sceptic', 'the re-judge output has an unfinished value');
else console.log(`\nThe sceptic: ${rj.replace(/\s+/g,' ').slice(0,230)}`);

// ---- every explainer the page promises ------------------------------------------------------------------------
for (const [id, who, must, prose] of [
  ['howStack','The CTO', /corner|centre|rounds/i],
  ['blueprintStack','The CTO', /konomi-mesh|meter|gate/i],
  ['adoptStack','The COO', /roll it out|department|machine/i],
  ['methodIn','The auditor', /instrument|setup|sealed|corpus/i],
  ['againstIn','The auditor', /against|single node|cheaper/i],
  ['exclIn','The CISO', /memory|datacentre|network|background/i],
  ['sealDiffIn','The auditor', /sealed|verdict|changed/i, true],
  ['foldIn','The scientist', /predict|fold|depth|rose/i, true],
  ['foldClaims','The scientist', /F1|F2|not tested|red/i, true],
  ['receipts','The CEO', /Wh|answers/],
  ['claimStack','The board', /pass|red/],
]) {
  const t = txt(id);
  // the seal record quotes the bug it is reporting, whose symptom was literally the word "undefined", so the
  // blunt word-check is wrong there: look for a value that failed to render instead.
  const unfinished = prose ? /NaN|\[object|undefined undefined|over undefined/ : /undefined|NaN|\[object/;
  if (!t || /Sealing now/.test(t)) gap(who, `the "${id}" section never filled`);
  else if (!must.test(t)) gap(who, `the "${id}" section does not answer what it promises`);
  else if (unfinished.test(t)) gap(who, `the "${id}" section shows an unfinished value: ...${(t.match(/.{0,60}(undefined|NaN|\[object).{0,40}/)||[''])[0]}...`);
}

// ---- the page must explain itself without the repo ------------------------------------------------------------
// the page a visitor reads is the static template PLUS what the script fills in
const staticTxt = readFileSync('live.tmp.html','utf8').slice(readFileSync('live.tmp.html','utf8').search(/<body[\s>]/i))
  .replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&pound;/g,'\u00a3').replace(/\s+/g,' ');
const whole = staticTxt + ' ' + [...els.values()].map(e=>e._t).join(' ');
for (const [who, re, what] of [
  ['The CEO', /what (it|this) is|works out what your/i, 'what it is, in plain words'],
  ['A newcomer', /Documents a day|tariff/i, 'how to start'],
  ['The CTO', /three rounds|one hop/i, 'how it works'],
  ['The CISO', /nothing.*leave|stay in this tab|only its own/i, 'where the data goes'],
  ['The board', /red|kept/i, 'the honest failures'],
  ['The buyer', /roll it out|ask us for/i, 'how to adopt it'],
]) if (!re.test(whole)) gap(who, `the page never says ${what}`);

// ---- page law -------------------------------------------------------------------------------------------------
const html = readFileSync('live.tmp.html','utf8');
const bodyTxt = html.slice(html.search(/<body[\s>]/i)).replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<[^>]+>/g,' ');
if (!/Powered by the Konomi architecture, created by Thomas Frumkin\./.test(bodyTxt)) gap('Page law','the Konomi credit is missing');
if (!/DSI \(Distributed Synthetic Intelligence\) and GEP by Gary W\. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC\./.test(bodyTxt)) gap('Page law','the DSI/GEP credit is missing');
if (/[£$€]\s?\d[\d,.]*\s*(?:\/|per|a|each)\s*(?:seat|user|month|mo\b|year|yr\b|licen[cs]e)/i.test(bodyTxt)) gap('Page law','a price of our own is on the page');

console.log('\n================ WALKTHROUGH RESULT ================');
if (!gaps.length) console.log('No gaps. Every control answered, every explainer filled, the receipt carries what an accountant needs.');
else { console.log(`${gaps.length} GAP(S) — fix before done:`); gaps.forEach((g,i)=>console.log(`  ${i+1}. ${g}`)); }
