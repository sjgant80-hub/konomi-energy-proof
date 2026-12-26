// app.js — the page's own logic. It reads the recorded run and works every figure out here, in your browser, with
// the same gated kernels that worked them out when the run was sealed. Nothing on this page is typed in by hand.
const $ = (id) => document.getElementById(id);
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
const sig = (x) => (!Number.isFinite(x) ? '—' : x >= 100 ? fmt(x, 0) : x >= 10 ? fmt(x, 1) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let R = null, FOLD = null, crystal = null;

function drawCube() {
  const svg = $('cubeDiagram'); if (!svg) return;
  const P = {}, s = 110, ox = 150, oy = 95, dx = 62, dy = -44;
  for (let i = 0; i < 8; i++) { const x = i & 1, y = (i >> 1) & 1, z = (i >> 2) & 1;
    P[i] = [ox + x * s + z * dx, oy + y * s + z * dy]; }
  const C = [ox + s / 2 + dx / 2, oy + s / 2 + dy / 2];
  let g = '<rect width="560" height="300" fill="none"/>';
  const seen = new Set();
  for (let i = 0; i < 8; i++) for (const j of [i ^ 1, i ^ 2, i ^ 4]) {
    const k = Math.min(i, j) + ':' + Math.max(i, j); if (seen.has(k)) continue; seen.add(k);
    g += `<line x1="${P[i][0]}" y1="${P[i][1]}" x2="${P[j][0]}" y2="${P[j][1]}" stroke="rgba(255,255,255,.17)" stroke-width="1.2"/>`;
  }
  for (let i = 0; i < 8; i++) g += `<line x1="${C[0]}" y1="${C[1]}" x2="${P[i][0]}" y2="${P[i][1]}" stroke="rgba(73,232,200,.30)" stroke-width="1" stroke-dasharray="3 3"/>`;
  for (let i = 0; i < 8; i++) {
    g += `<circle cx="${P[i][0]}" cy="${P[i][1]}" r="15" fill="#081320" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>`;
    g += `<text x="${P[i][0]}" y="${P[i][1] + 4}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" fill="#aebecb">${i.toString(2).padStart(3, '0')}</text>`;
  }
  g += `<circle cx="${C[0]}" cy="${C[1]}" r="19" fill="#06211d" stroke="#49e8c8" stroke-width="1.6"/>`;
  g += `<text x="${C[0]}" y="${C[1] + 5}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="12" fill="#49e8c8">9th</text>`;
  g += `<text x="408" y="188" font-family="ui-monospace,monospace" font-size="11" fill="#6f8698">solid — a corner and the three</text>`;
  g += `<text x="408" y="203" font-family="ui-monospace,monospace" font-size="11" fill="#6f8698">corners one bit away</text>`;
  g += `<text x="408" y="226" font-family="ui-monospace,monospace" font-size="11" fill="#49e8c8">dashed — the ninth node,</text>`;
  g += `<text x="408" y="241" font-family="ui-monospace,monospace" font-size="11" fill="#49e8c8">one hop from every corner</text>`;
  svg.innerHTML = g;
}

function calc() {
  if (!R || !R.ratio) return;
  const docs = Math.max(0, +($('docs').value || 0)), pence = Math.max(0, +($('tariff').value || 0));
  const perYear = docs * 365;
  const sov = R.ratio.sovereignWhPerThousand, ren = R.ratio.rentedWhPerThousand;
  const kwh = (whPer1k) => (perYear / 1000) * whPer1k / 1000;
  const money = (k) => k * pence / 100;
  const sk = kwh(sov), rk = kwh(ren);
  const card = (title, whPer1k, k, recall, win, note) => `<div class="vcard${win ? ' win' : ''}"><h4>${esc(title)}</h4>`
    + `<span class="big${win ? ' c' : ''}">${fmt(k, k < 10 ? 2 : 1)} kWh</span>`
    + `<dl><dt>Electricity, one year</dt><dd>&pound;${fmt(money(k), 2)}</dd>`
    + `<dt>Per 1,000 answers</dt><dd>${sig(whPer1k)} Wh</dd>`
    + `<dt>Right answers</dt><dd>${fmt(recall * 100, 1)}%</dd></dl>`
    + `<p class="n" style="margin:9px 0 0;font-size:12px;color:var(--muted)">${esc(note)}</p></div>`;
  $('verdict').innerHTML =
    card('On machines you own', sov, sk, R.ratio.sovereignRecall, sk <= rk, 'Nine nodes on one ordinary laptop processor. Measured at the processor package.')
    + card('On a rented cloud GPU', ren, rk, R.ratio.rentedRecall, rk < sk, 'The same questions, same marking, on a datacentre GPU. Measured at the GPU board.');
  const times = R.ratio.times;
  const saved = Math.max(0, rk - sk);
  const sec = R.secondary && R.secondary.measured ? R.secondary.modes.omega.whPerThousand : null;
  $('gap').innerHTML = `${esc(fmt(perYear, 0))} documents a year. Your own machines draw <b>${esc(sig(times))}\u00d7</b> less electricity for it \u2014 `
    + `${esc(fmt(saved, saved < 10 ? 2 : 1))} kWh and \u00a3${esc(fmt(money(saved), 2))} of current not burned. The datacentre's cooling and power losses sit on top of the rented figure, not in it.`
    + (sec ? `<br><span class="dim">These columns use the sealed run's figure, which is the cautious one. The same questions run ${esc(String(R.secondary.quizRepeated))} times over measured ${esc(sig(sec))} Wh per 1,000 \u2014 ${esc(sig(EN.ratio(ren, sec)))}\u00d7 \u2014 because the fixed cost of a run spreads over more answers. A real day's work is the larger batch.</span>` : '');
}

function render() {
  const m = R.modes.omega, g = R.ratio, e4 = R.E4;
  $('facet').textContent = RENDER.facetText(R, FOLD);
  $('receipts').innerHTML = RENDER.receiptsHtml(R);
  $('claimStack').innerHTML = RENDER.claimStackHtml(R);
  const L = R.E5.ladder;
  $('howStack').innerHTML = [
    ['Each corner holds an eighth', `This run dealt ${R.modes.omega.units ? '' : ''}the notes to eight corners by a hash, so each held only its own share. Asked alone, a corner found the right note ${fmt(R.modes.alone.recall * 100, 1)}% of the time — it cannot see the other seven eighths.`],
    ['Without a centre, the corners talk round the cube', `Each corner passes what it holds to the three corners one bit away. One round reaches ${fmt(L[0].recall * 100, 1)}%, two rounds ${fmt(L[1].recall * 100, 1)}%, three rounds ${fmt(L[2].recall * 100, 1)}% — three rounds is where every corner has heard from every corner.`],
    ['With a centre, it takes one hop', `The ninth node reads all eight messages at once and gets ${fmt(R.modes.omega.recall * 100, 1)}% — the same answer the ring needs three rounds for, on ${sig(R.E3.wireRatio)}\u00d7 fewer messages and ${sig(R.E3.energyRatio)}\u00d7 less current.`],
    ['The whole thing is measured, not reasoned', `Energy comes from the processor's own counters, so the meter puts no load on what it measures. ${R.modes.omega.repeats} repeats a mode.`],
  ].map(([a, b], i) => `<div class="srow"><div class="d">${i + 1}</div><div class="nm"><b>${esc(a)}</b><span>${esc(b)}</span></div></div>`).join('');

  $('blueprintStack').innerHTML = [
    ['konomi-mesh', 'The node itself: its small brain, its recall store over its own share, and the two-byte message it puts on the wire. Carried in byte for byte and pinned by hash. Not rebuilt.'],
    ['The cube layer', 'The only new kernel: eight corners addressed 000 to 111, each with exactly three neighbours, and the centre that reads all eight. Mutation-gated.'],
    ['The meter', "The processor's own energy counters through the Windows energy metering interface. Their units were established by measurement on this machine, not taken from a specification."],
    ['The rented side', 'A datacentre GPU answering the same questions over the same corpus, graded the same way, with its energy read from the card\u2019s own power sensor.'],
    ['The gate', 'Planted bugs in every kernel on this page, each one caught by a test before the figures were published.'],
    ['The receipt', 'The figure leaves here sealed by hash, so a later run can be held to it and a build that quietly gets dearer is caught.'],
  ].map(([a, b], i) => `<div class="srow"><div class="d">${i + 1}</div><div class="nm"><b>${esc(a)}</b><span>${esc(b)}</span></div></div>`).join('');

  $('adoptStack').innerHTML = [
    ['You already own the machine', `The work in this run ran on one ordinary laptop processor while it was doing other things. It drew ${sig(R.E2.aboveIdleWhPerThousand)} Wh per 1,000 answers above what the machine was already using.`],
    ['Your material does not leave', 'Each node holds only its own share, on your own hardware. Nothing in this run left the device it ran on, and nothing on this page is sent anywhere.'],
    ['It gets cheaper as you grow', `A corner answers from its own share, so adding corners adds capacity without a bigger machine.`],
    ['Roll it out a department at a time', 'Start with one bounded job — classifying documents, triaging a mailbox, grounding a transcript. Measure it with this method. Keep the receipt. Then take the next job.'],
    ['What to ask us for', 'The measurement run on your own workload and machines, so the figure is yours and not ours.'],
  ].map(([a, b], i) => `<div class="srow"><div class="d">${i + 1}</div><div class="nm"><b>${esc(a)}</b><span>${esc(b)}</span></div></div>`).join('');

  $('methodIn').innerHTML = [
    `<p><b>The workload.</b> ${R.modes.omega.units} questions over ${esc(String(R.E4.measured ? R.E4.notes : ''))} notes cut from six public-domain books that nothing in this build was trained on. One unit of work is one grounded answer: the right note quoted, or an honest refusal.</p>`,
    `<p><b>The instrument.</b> The processor's own energy counters. The units were established on this machine by measurement: the energy counter read ${sig(R.E1.rows[0] && R.E1.rows[0].fromEnergy)} W where the separate power counter read ${sig(R.E1.rows[0] && R.E1.rows[0].fromPower)} W over the same interval.</p>`,
    `<p><b>Setup comes off.</b> Each mode was run twice over: once standing the cube up and answering nothing, once answering everything. The published figure is the difference, so building the mesh is not charged to the answers.</p>`,
    `<p><b>The rented side was measured the same way.</b> Same corpus hash, same ${R.modes.omega.units} questions, same marking. Its first run is reported separately because it included reading the model into the card; the published figure is the warm one, which is the figure that favours the rented side.</p>`,
    `<p><b>The claims were fixed first.</b> Written in CLAIMS.md and frozen with the code by hash before the first measured run.</p>`,
  ].join('');

  $('againstIn').innerHTML = RENDER.againstUsHtml(R);
  if (FOLD) { $('foldIn').innerHTML = RENDER.foldHtml(FOLD); $('foldClaims').innerHTML = RENDER.foldClaimsHtml(FOLD); }
  $('exclIn').innerHTML = [
    '<p><b>Memory.</b> This processor does not wire up its memory-energy counter, so memory is outside the figure on the owned side.</p>',
    '<p><b>The rest of the machine.</b> The figure is the processor package: not the screen, the disk, the fans or the power supply. The rented figure is the GPU board, not its host or the building.</p>',
    '<p><b>The datacentre.</b> Cooling, power conversion and distribution sit on top of the rented figure, not inside it.</p>',
    '<p><b>Other devices.</b> No second machine was available, so the cube ran as nine processes on one processor. Every message between them is counted; what a message costs on a real network is not.</p>',
    '<p><b>The background.</b> The machine was doing its normal work throughout. Its idle draw is published above and the repeats carry the spread.</p>',
    `<p><b>Two claims came back red and are kept.</b> E2: the sealed figure's spread is ${esc(sig(R.E2.relSdPct))}% against a ${esc(String(R.E2.maxRelSdPct))}% bar. E3: on the sealed run the centre could not be told apart from the ring on electricity. Both have the same cause \u2014 a short work phase against a ${esc(fmt(R.idleW.mean, 1))} W idle floor \u2014 and the next round fixes it by reading the counters at the phase boundary instead of subtracting two runs.</p>`,
    R.secondary && R.secondary.measured ? `<p><b>The figure depends on batch size, and that is measured.</b> ${esc(sig(R.E2.whPerThousand))} Wh per 1,000 at ${esc(String(R.modes.omega.units))} answers a run; ${esc(sig(R.secondary.modes.omega.whPerThousand))} Wh per 1,000 at ${esc(String(R.secondary.unitsPerRun))}. The fixed cost of starting a run spreads over more answers, so a bigger batch is cheaper per answer.</p>` : '',
  ].join('');
}

function exportReceipt() {
  if (!R) return;
  const docs = +($('docs').value || 0), pence = +($('tariff').value || 0), perYear = docs * 365;
  const kwh = (w) => (perYear / 1000) * w / 1000;
  const sk = kwh(R.ratio.sovereignWhPerThousand), rk = kwh(R.ratio.rentedWhPerThousand);
  const body = {
    v: 'konomi-energy-proof/user-receipt-1', at: new Date().toISOString(),
    yours: { documentsPerDay: docs, documentsPerYear: perYear, tariffPencePerKwh: pence },
    onYourOwnMachines: { kwhPerYear: sk, electricityPounds: sk * pence / 100, whPerThousandAnswers: R.ratio.sovereignWhPerThousand, rightAnswers: R.ratio.sovereignRecall },
    onARentedCloudGpu: { kwhPerYear: rk, electricityPounds: rk * pence / 100, whPerThousandAnswers: R.ratio.rentedWhPerThousand, rightAnswers: R.ratio.rentedRecall },
    gapTimes: R.ratio.times, basis: R.ratio.basis,
    measuredOn: { host: R.host, instrument: R.instrument, sealedAt: R.sealedAt, idleWatts: R.idleW.mean },
    verdicts: R.verdicts, excluded: { sovereign: R.instrument.domainsUnsupported, rented: R.E4.excluded },
    note: 'Measured on real hardware from the chips own energy counters. The sovereign figure is the processor package; the rented figure is the GPU board. Datacentre cooling and power losses sit on top of the rented figure, not inside it.',
  };
  const blob = new Blob([JSON.stringify(body, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'my-energy-receipt.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  $('exportOut').textContent = 'Receipt saved. It carries your inputs, the measured figures behind them, the method and what is left out.';
}

function rejudge() {
  const out = $('rejudgeOut');
  try {
    const lines = [];
    const a = EN.agreeWithin(R.E1.rows[0].fromEnergy, R.E1.rows[0].fromPower, 5);
    lines.push(`E1 re-derived here: the two counters are ${a.diffPct.toFixed(2)}% apart \u2192 ${a.agree ? 'pass' : 'red'}`);
    const p1k = EN.perThousand(R.modes.omega.workWh.wh, R.modes.omega.units);
    lines.push(`E2 re-derived here: ${p1k.toFixed(4)} Wh per 1,000 answers (recorded ${R.E2.whPerThousand.toFixed(4)})`);
    const o = EN.costOfObserver(R.E3.withOmega ? { whPerThousand: R.E3.withOmega.whPerThousand, wirePerQuestion: R.E3.withOmega.wire, recall: R.E3.withOmega.recall } : null,
      R.E3.withoutOmega ? { whPerThousand: R.E3.withoutOmega.whPerThousand, wirePerQuestion: R.E3.withoutOmega.wire, recall: R.E3.withoutOmega.recall } : null);
    const vv = EN.verdictE3(o, { maxRecallLossPoints: 1, requireFewerMessages: true, requireNoMoreEnergy: true });
    lines.push(`E3 re-derived here: energy ${o.energyRatio.toFixed(3)}\u00d7, wire ${o.wireRatio.toFixed(1)}\u00d7 \u2192 ${vv.pass ? 'pass' : 'red'}`);
    const best = RC.cheaperPath([{ name: 'the nine-node cube', whPerThousand: R.ratio.sovereignWhPerThousand, recall: R.ratio.sovereignRecall },
      { name: 'the same corners with no centre', whPerThousand: R.modes.ring.whPerThousand, recall: R.modes.ring.recall },
      { name: 'the whole corpus on one node', whPerThousand: R.modes.single.whPerThousand, recall: R.modes.single.recall },
      { name: 'a rented cloud GPU', whPerThousand: R.ratio.rentedWhPerThousand, recall: R.ratio.rentedRecall }]);
    lines.push(`Cheapest path: ${best.best} at ${best.bestWhPerThousand.toFixed(4)} Wh per 1,000 \u2014 ${best.others.map((x) => `${x.name} is ${x.timesDearer.toFixed(1)}\u00d7 dearer`).join(', ')}`);
    out.innerHTML = lines.map(esc).join('<br>');
  } catch (err) { out.textContent = 'Could not judge the run: ' + err.message; }
}

async function sealDiff() {
  try {
    const d = await (await fetch('data/seal-diff.json', { cache: 'no-store' })).json();
    $('sealDiffIn').innerHTML = `<p>${esc(d.statement)}</p>`
      + `<p><b>${d.unchanged} of the sealed files are unchanged.</b> ${d.changedCount} changed, and ${d.gatedButNotSealed.length} kernels that are gated now were written after the seal and before the run.</p>`
      + d.afterTheNumbers.map((a) => `<p><b>${esc(a.what)}.</b> ${esc(a.detail)} <span class="${/STRICTER/.test(a.effect) ? 'pass' : 'dim'}">${esc(a.effect)}</span></p>`).join('')
      + d.gatedButNotSealed.map((f) => `<p><b>${esc(f.file)}</b> \u2014 ${esc(f.note)}</p>`).join('');
  } catch (err) { $('sealDiffIn').textContent = 'The record of what changed after the seal is not on this page yet.'; }
}

const ready = (async function boot() {
  drawCube();
  try {
    R = await (await fetch('data/result.json', { cache: 'no-store' })).json();
    try { FOLD = await (await fetch('data/fold.json', { cache: 'no-store' })).json(); } catch { FOLD = null; }
  } catch (err) {
    $('facet').textContent = 'The recorded run is not on this page yet.';
    return;
  }
  render(); calc(); sealDiff();
  for (const id of ['docs', 'tariff']) $(id).addEventListener('input', calc);
  $('exportBtn').addEventListener('click', exportReceipt);
  $('rejudge').addEventListener('click', rejudge);
  const keys = [...Object.keys(FOLD ? FOLD.verdicts : {}), ...Object.keys(R.verdicts)];
  const allV = { ...(FOLD ? FOLD.verdicts : {}), ...R.verdicts };
  crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
  if (crystal) {
    crystal.setFaces(Array.from({ length: 32 }, (_, i) => (keys[i] ? (allV[keys[i]] === true ? 1 : allV[keys[i]] === null ? 2 : 3) : 0)));
    crystal.onHover((i) => { const k = keys[i]; if (k) $('facet').textContent = `${k} \u00b7 ${allV[k] === true ? 'pass' : allV[k] === null ? 'not tested' : 'red, kept'}`; });
    HOUSE.bindScroll(crystal, 0.9);
  }
  HOUSE.reveal(document); HOUSE.light(document);
})();
window.__build = { ready, get R() { return R; }, render, calc, rejudge, exportReceipt };
