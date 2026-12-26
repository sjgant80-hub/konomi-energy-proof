// render.mjs — the page's receipts and verdicts, built from the recorded run. One source of truth: the page calls
// these in the browser and the builder calls them to bake the same HTML into index.html, so what a visitor is
// served and what their browser works out are never two different things.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }) : '\u2014');
const sig = (x) => (!Number.isFinite(x) ? '\u2014' : x >= 100 ? fmt(x, 0) : x >= 10 ? fmt(x, 1) : x >= 1 ? fmt(x, 2) : fmt(x, 4));
const ratio = (a, b) => (Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? a / b : NaN);

export function one(label, value, note, source) {
  return `<div class="stat reveal"><div class="n"><span class="now">${value}</span></div>`
    + `<div class="lab">${esc(label)} \u00b7 ${esc(note)}</div>`
    + (source ? `<a class="src" href="${esc(source)}">receipt: the recorded run \u2197</a>` : '<span class="src pend">sealing now</span>')
    + '</div>';
}

export function receiptsHtml(R) {
  if (!R || !R.modes || !R.modes.omega) return '<div class="stat reveal"><div class="n"><span class="wait">\u2014</span></div><div class="lab">The first sealed run. Sealing now.</div></div>';
  const m = R.modes.omega, g = R.ratio, e4 = R.E4;
  const rows = [
    one('On your own machines', `${sig(g && g.sovereignWhPerThousand)} <small>Wh / 1,000 answers</small>`,
      `nine nodes on one laptop processor, ${m.repeats} repeats, \u00b1${sig(m.whPerThousandSd)} Wh`, 'data/result.json'),
    one('On a rented cloud GPU', `${sig(e4.measured && e4.whPerThousand.mean)} <small>Wh / 1,000 answers</small>`,
      e4.measured ? `${e4.gpu.split(',')[0]}, ${e4.repeats} warm repeats, \u00b1${sig(e4.whPerThousand.sd)} Wh` : 'not measured', 'data/gpu-result-2.json'),
    one('The gap', `${sig(g && g.times)}\u00d7`, 'silicon to silicon: processor package against GPU board', 'data/result.json'),
    one('Per 1,000 right answers', `${sig(g && g.timesPerCorrect)}\u00d7`, 'the same comparison counting only the answers that were right', 'data/result.json'),
    one('Right answers, your machines', `${fmt(m.recall * 100, 1)}<small>%</small>`,
      `on ${m.units} questions over books nothing was trained on`, 'data/result.json'),
    one('Right answers, rented GPU', `${fmt(e4.measured ? e4.recall.mean * 100 : NaN, 1)}<small>%</small>`,
      'the same questions, the same marking', 'data/gpu-result-2.json'),
    one('The ninth node, on the wire', `${sig(R.E3 && R.E3.wireRatio)}\u00d7`,
      'fewer messages than the same eight corners agreeing without it, and three rounds down to one hop', 'data/result.json'),
    one('The two counters agree to', `${sig(R.E1.diffPct && R.E1.diffPct.mean)}<small>%</small>`,
      `both read as interval means over the same window, idle and loaded, ${R.E1.n} windows`, 'data/e1-counters.json'),
    one('This machine, left alone', `${fmt(R.idleW.mean, 1)} <small>W</small>`,
      'the processor package idling, five readings of a minute each', 'data/measured-raw.json'),
  ];
  if (R.secondary && R.secondary.measured) {
    rows.push(one('At a working batch size', `${sig(R.secondary.modes.omega.whPerThousand)} <small>Wh / 1,000 answers</small>`,
      `the same questions put through ${R.secondary.quizRepeated} times over, ${R.secondary.unitsPerRun} answers a run \u2014 a second measurement, not the sealed one`, 'data/secondary-raw.json'));
    rows.push(one('Which makes the gap', `${sig(ratio(R.E4.whPerThousand.mean, R.secondary.modes.omega.whPerThousand))}\u00d7`,
      'at that batch size, against the same rented GPU figure', 'data/secondary-raw.json'));
    rows.push(one('The ninth node, on electricity', `${sig(R.secondary.observer.energyRatio)}\u00d7`,
      `cheaper than the ring it replaces, once the run is long enough to tell them apart \u2014 ${sig(R.secondary.observer.resolvability.sigmas)} standard errors`, 'data/secondary-raw.json'));
  }
  if (R.cheapest && R.cheapest.singleBeatsCube) {
    rows.push(one('What the gate found against us', `${sig(R.cheapest.timesCheaper)}\u00d7`,
      'on one machine at this scale, the whole corpus on a single node answered the same questions for less current than the cube, at the same recall', 'data/result.json'));
  }
  return rows.join('');
}

/** againstUsHtml(R) — the finding that goes against the build, on the page rather than in a drawer */
export function againstUsHtml(R) {
  if (!R || !R.cheapest) return '';
  const c = R.cheapest;
  const rows = c.paths.map((p) => `<tr><td>${esc({ omega: 'the nine-node cube, with its centre', ring: 'the same eight corners, no centre', single: 'the whole corpus on one node', alone: 'one corner alone, no exchange' }[p.name] || p.name)}</td>`
    + `<td class="n">${sig(p.whPerThousand)}</td><td class="n">\u00b1${sig(p.sd)}</td><td class="n">${fmt(p.recall * 100, 1)}%</td><td class="n">${fmt(p.workMs / 1000, 1)}s</td></tr>`).join('');
  return `<p>Lowest energy cost wins is a rule, so it has to be allowed to go against the build that wrote it. It did.</p>`
    + `<table class="m"><thead><tr><th>path</th><th>Wh / 1,000</th><th>spread</th><th>right</th><th>work</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p><b>On one machine, at this scale, the cube is not the cheaper path.</b> The whole corpus on a single node answered the same questions for ${sig(c.timesCheaper)}\u00d7 less current at the same ${fmt(R.modes.single.recall * 100, 1)}% recall, and the two are ${sig(c.singleVsCube.sigmas)} standard errors apart, so that is a real gap and not noise.</p>`
    + `<p><b>What the cube is for, then.</b> Not spending less current on one laptop. It is for answering when no single node may hold more than its own eighth of the material, and for keeping on answering as the device gets smaller. Both paths are yours and both beat the rented GPU; the cube is the one that still works when one machine cannot hold everything.</p>`
    + `<p><b>One row there is noise, and says so.</b> The single corner's figure clamped: its full run read below its own setup run, which is the measurement floor showing through, not free work. It is left in the table rather than dropped.</p>`;
}

export const LABELS = { E1: 'the instrument is real', E2: 'the sovereign number',
  E3: 'the ninth node pays for itself', E4: 'the rented baseline',
  E5: 'three rounds saturate the cube', E6: 'no fabricated number' };

export function whyHtml(R) {
  const e4 = R.E4;
  return {
    E1: `the two counters agree to ${sig(R.E1.diffPct.mean)}% on average and ${sig(R.E1.diffPct.max)}% at worst, read as interval means over the same window, idle and loaded, against a ${R.E1.tolerancePct}% bar fixed first`,
    E2: `${sig(R.E2.whPerThousand)} Wh per 1,000 answers, but a ${sig(R.E2.relSdPct)}% spread over ${R.E2.repeats} repeats against a ${R.E2.maxRelSdPct}% bar. The cause: the work's energy is the difference between two separately measured runs, each small against this machine's ${fmt(R.idleW.mean, 1)} W idle floor, so the subtraction carries the floor's noise`,
    E3: `the wire and the hops pass \u2014 ${sig(R.E3.wireRatio)}\u00d7 fewer messages, three rounds down to one, recall identical. The sealed energy bar does not: ${sig(R.E3.energyRatio)}\u00d7 here, a gap of only ${sig(R.E3.energyResolvability.sigmas)} standard errors, so on this run the centre and the ring cannot be told apart on electricity`
      + (R.secondary && R.secondary.measured ? `. Run ${R.secondary.quizRepeated} times longer the gap does resolve, at ${sig(R.secondary.observer.energyRatio)}\u00d7 and ${sig(R.secondary.observer.resolvability.sigmas)} standard errors \u2014 but that is a second measurement, and the sealed claim stays red` : ''),
    E4: e4.measured ? `${sig(e4.whPerThousand.mean)} Wh per 1,000 answers on ${e4.gpu.split(',')[0]}, read from the card's own power sensor over the same corpus hash` : 'no instrument was available',
    E5: `${fmt(R.E5.ladder[0].recall * 100, 1)}% at one round, ${fmt(R.E5.ladder[1].recall * 100, 1)}% at two, ${fmt(R.E5.ladder[2].recall * 100, 1)}% at three \u2014 exactly the ${fmt(R.E5.undividedRecall * 100, 1)}% the same corpus gives undivided on one node`,
    E6: 'every figure on this page is read from a recorded file and worked out again in your browser',
  };
}

export function claimStackHtml(R) {
  if (!R || !R.verdicts) return '<div class="srow"><div class="d">\u2014</div><div class="nm"><b>Sealing now.</b></div></div>';
  const why = whyHtml(R), v = R.verdicts;
  return Object.keys(LABELS).map((k) => `<div class="srow${v[k] ? '' : ' red'}"><div class="d">${k}</div>`
    + `<div class="nm"><b>${esc(LABELS[k])}</b><span>${esc(why[k])}</span>`
    + `<span class="tag ${v[k] ? 'cy' : 'rd'}">${v[k] ? 'pass' : 'red \u00b7 kept'}</span></div></div>`).join('');
}

export function facetText(R) {
  if (!R || !R.ratio) return 'Sealing now.';
  const n = Object.values(R.verdicts).filter(Boolean).length, t = Object.keys(R.verdicts).length;
  return `${sig(R.ratio.times)}\u00d7 less electricity, measured \u00b7 ${n} of ${t} claims passed, ${t - n} red and kept`;
}
