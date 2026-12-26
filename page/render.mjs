// render.mjs — the page's receipts and verdicts, built from the recorded run. One source of truth: the page calls
// these in the browser and the builder calls them to bake the same HTML into index.html, so what a visitor is
// served and what their browser works out are never two different things.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }) : '\u2014');
const list = (a) => (a.length < 2 ? String(a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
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
      `nine nodes on one laptop, ${m.repeats} repeats, \u00b1${sig(m.whPerThousandSd)} Wh`, 'data/result.json'),
    one('On a rented cloud GPU', `${sig(e4.measured && e4.whPerThousand.mean)} <small>Wh / 1,000 answers</small>`,
      e4.measured ? `${e4.gpu.split(',')[0]}, ${e4.repeats} warm repeats, \u00b1${sig(e4.whPerThousand.sd)} Wh` : 'not measured', 'data/gpu-result-2.json'),
    one('The gap', `${sig(g && g.times)}\u00d7`, 'processor package against GPU board', 'data/result.json'),
    one('Per 1,000 right answers', `${sig(g && g.timesPerCorrect)}\u00d7`, 'counting only the answers that were right', 'data/result.json'),
    one('Right answers, your machines', `${fmt(m.recall * 100, 1)}<small>%</small>`,
      `${m.units} questions, books nothing was trained on`, 'data/result.json'),
    one('Right answers, rented GPU', `${fmt(e4.measured ? e4.recall.mean * 100 : NaN, 1)}<small>%</small>`,
      'the same questions, the same marking', 'data/gpu-result-2.json'),
    one('The ninth node, on the wire', `${sig(R.E3 && R.E3.wireRatio)}\u00d7`,
      'fewer messages than the same corners with no centre; three rounds down to one hop', 'data/result.json'),
    one('The two counters agree to', `${sig(R.E1.diffPct && R.E1.diffPct.mean)}<small>%</small>`,
      `interval means over the same window, idle and loaded, ${R.E1.n} windows`, 'data/e1-counters.json'),
    one('This machine, left alone', `${fmt(R.idleW.mean, 1)} <small>W</small>`,
      'the package idling, five readings of a minute', 'data/measured-raw.json'),
  ];
  if (R.secondary && R.secondary.measured) {
    rows.push(one('At a working batch size', `${sig(R.secondary.modes.omega.whPerThousand)} <small>Wh / 1,000 answers</small>`,
      `${R.secondary.unitsPerRun} answers a run \u2014 a second measurement, not the sealed one`, 'data/secondary-raw.json'));
    rows.push(one('Which makes the gap', `${sig(ratio(R.E4.whPerThousand.mean, R.secondary.modes.omega.whPerThousand))}\u00d7`,
      'at that batch size, against the rented figure', 'data/secondary-raw.json'));
    rows.push(one('The ninth node, on electricity', `${sig(R.secondary.observer.energyRatio)}\u00d7`,
      `cheaper than the ring, once the run is long enough to tell them apart: ${sig(R.secondary.observer.resolvability.sigmas)} standard errors`, 'data/secondary-raw.json'));
  }
  if (R.cheapest && R.cheapest.singleBeatsCube) {
    rows.push(one('What the gate found against us', `${sig(R.cheapest.timesCheaper)}\u00d7`,
      'one node holding everything beat the cube on current, at the same recall', 'data/result.json'));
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

export function facetText(R, D) {
  if (!R || !R.ratio) return 'Sealing now.';
  const v = { ...(D && D.verdicts ? D.verdicts : {}), ...R.verdicts };
  const n = Object.values(v).filter((x) => x === true).length, t = Object.keys(v).length;
  const head = D && D.F2 ? `the fold prediction failed: ${sig(D.F2.raw.meanRatio)}\u00d7 a step where ${D.prediction.target} was predicted` : `${sig(R.ratio.times)}\u00d7 less electricity, measured`;
  return `${head} \u00b7 ${n} of ${t} claims passed, ${t - n} red or not tested`;
}

/** foldHtml(D) — round 2's headline: the curve, short, with the reasoning one click away. */
export function foldHtml(D) {
  if (!D || !Array.isArray(D.curve) || !D.curve.length) return '<p>Sealing now.</p>';
  const rows = D.curve.map((c) => `<tr><td class="n">${c.depth}</td>`
    + `<td class="n">${fmt(c.leaves, 0)}`
    + (c.leavesHolding === c.leaves ? '' : `<span class="sub">${fmt(c.leavesHolding, 0)} holding</span>`) + `</td>`
    + `<td class="n">${fmt(c.notesPerLeaf, 1)}</td><td class="n">${fmt(c.repliesPerQuestion, 0)}</td>`
    + `<td class="n">${sig(c.whPerThousand)}</td><td class="n">\u00b1${sig(c.sd)}</td>`
    + `<td class="n">${fmt(c.recall * 100, 1)}%</td></tr>`).join('');
  const steps = (D.F1.raw.steps || []).map((s) => `${s.from}\u2009\u2192\u2009${s.to} <b>${sig(s.ratio)}\u00d7</b>`).join(' \u00b7 ');
  const last = D.curve[D.curve.length - 1];
  return `<p>Written down before the run: fold the mesh deeper and energy per answer falls, at a steady ratio near <b>${D.prediction.target}</b>. <b class="fail">It did not.</b></p>`
    + `<table class="m"><thead><tr><th>depth</th><th>leaves</th><th>notes each</th><th>replies / question</th><th>Wh / 1,000</th><th>spread</th><th>right</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p>It rose at every fold: ${steps}. A mean step of <b>${sig(D.F2.raw.meanRatio)}\u00d7</b> where ${D.prediction.target} was predicted.</p>`
    + `<p>${D.repeats} repeats, the same corpus and the same ${D.questions} questions at every depth.</p>`
    + `<details class="honest"><summary>Why it rose, what folding did buy, and why this run cannot even test the prediction</summary><div class="in">`
    + `<p><b>Why, measured rather than argued.</b> Each fold adds one routing level. A question costs ${D.curve[0].repliesPerQuestion} replies at depth ${D.curve[0].depth} and ${fmt(last.repliesPerQuestion, 0)} at depth ${last.depth}.</p>`
    + `<p>The cost of one reply barely moves: ${sig(D.bought.whPerReplyFlat.mean)} \u00b1 ${sig(D.bought.whPerReplyFlat.sd)} Wh per 1,000 replies. A reply is paid mostly in fixed overhead.</p>`
    + `<p>So the saving from each node holding a ninth as much never arrives, and the extra level is paid in full.</p>`
    + `<p><b>What folding did buy.</b> ${fmt(D.bought.capacityTimes, 0)}\u00d7 the nodes on the same machine, ${D.bought.leavesFrom} to ${fmt(D.bought.leavesTo, 0)} leaves, for ${sig(D.bought.energyPerAnswerTimes)}\u00d7 the energy per answer.</p>`
    + `<p>More mesh in the same box is real and measured. Cheaper answers are not.</p>`
    + `<p><b>Weaker than a plain failure.</b> A rule sealed before the run says a depth losing more than ${D.F3.maxDropPoints} points of recall cannot lend its energy figure to the prediction. Every deeper fold did.</p>`
    + `<p>So on its own sealed terms the prediction is <b>not tested</b> here, and the raw figures move the other way. The next round must make the routing hold its accuracy before the curve means anything.</p>`
    + `</div></details>`
    + rulersHtml(D);
}

/** rulersHtml(D) — the one measured curve read against every denominator, after a challenge that it had been
 *  divided by the wrong one. Every figure comes from D.rulers, which the kernel derives from the recorded run. */
export function rulersHtml(D) {
  const R = D && D.rulers;
  if (!R || !Array.isArray(R.rulers)) return '';
  const name = { answers: 'per answer', replies: 'per reply', leaves: 'per leaf' };
  const note = { answers: 'the sealed ruler \u2014 the same questions over the same corpus at every depth',
    replies: "divides by the mesh's own internal messages", leaves: 'divides by the node count' };
  const first = D.curve[0], last = D.curve[D.curve.length - 1];
  const unfair = R.fairness.filter((f) => !f.counts);
  const byName = Object.fromEntries(R.rulers.map((r) => [r.name, r]));
  const rows = R.rulers.map((r) => `<tr><td><b>${name[r.name] || r.name}</b><br><span class="sub">${esc(note[r.name] || '')}</span></td>`
    + `<td class="n">${r.steps.map((s) => fmt(s.ratio, 4)).join(' \u00b7 ')}</td>`
    + `<td class="n"><b>${fmt(r.meanRatio, 4)}\u00d7</b></td>`
    + `<td class="n"><span class="tag ${r.withinWindow ? 'cy' : 'rd'}">${r.withinWindow ? 'inside' : 'outside'}</span></td></tr>`).join('');
  let out = `<details class="honest"><summary>Whether this answer depends on how the work was counted</summary><div class="in">`
    + `<p>A reading of this run held that the curve was divided by the wrong thing: a question costs ${fmt(first.repliesPerQuestion, 0)} replies at depth ${first.depth} and ${fmt(last.repliesPerQuestion, 0)} at depth ${last.depth}, so dividing by answers charges the deeper folds for work they did. The arithmetic is right.</p>`
    + `<p>The ruler was kept, and here is why. The figure is per 1,000 <b>answered questions</b>: the same ${D.questions} questions over the same ${fmt(D.corpus.notes, 0)} notes at every depth. The delivered task never changes.</p>`
    + `<p>A design needing four times the internal messages to answer the same question has spent four times as much. Dividing by those messages charges the reader for the machinery and calls it work.</p>`
    + `<p>So all three readings are published. A result that survives every ruler is worth more than one that needs the right ruler.</p>`
    + `<table class="m"><thead><tr><th>ruler</th><th>step by step</th><th>mean step</th><th>window ${D.prediction.window[0]}\u2013${D.prediction.window[1]}</th></tr></thead><tbody>${rows}</tbody></table>`
    + `<p><b>No ruler lands inside the window declared before the run.</b> Per reply the curve is flat, and flat is not a fall. Per leaf it falls far faster than ${D.prediction.target}, which is what dividing by a count that grows nine-fold a step does to any mesh.</p>`;
  const pr = D.curve.map((c) => ({ d: c.depth, v: c.whPerThousand / c.repliesPerQuestion }));
  const low = pr.reduce((a, b) => (b.v < a.v ? b : a));
  if (low.d !== pr[pr.length - 1].d) {
    out += `<p><b>And flat describes the mean, not the shape.</b> A reply costs ${sig(pr[0].v * 1000)} at depth ${pr[0].d}, falls to ${sig(low.v * 1000)} at depth ${low.d}, then rises to ${sig(pr[pr.length - 1].v * 1000)} at depth ${pr[pr.length - 1].d}, in millionths of a watt-hour.</p>`
      + `<p>A probe costs more at the deepest fold than at the one above it, though its node holds nine times less. That upturn lands exactly where the corpus runs out.</p>`;
  }
  if (unfair.length) {
    const u = unfair[0], fair = byName.answers && byName.answers.fair;
    const urow = D.curve.find((c) => c.depth === u.depth);
    out += `<p><b>Fair ground.</b> The same reading found depth ${u.depth} is not fair ground: only ${fmt(u.holding, 0)} of its ${fmt(u.leaves, 0)} leaves hold any corpus, ${fmt(urow.notesPerLeaf, 2)} notes each, so it is partly measuring the cost of addressing empty air.</p>`;
    if (fair) out += `<p>Depths ${list(fair.depths)} are fully populated. On those alone the steps are ${fair.steps.map((s) => fmt(s.ratio, 4)).join(' and ')}, a mean of <b>${fmt(fair.meanRatio, 4)}\u00d7</b>. <b class="fail">The prediction fails on perfectly fair ground too.</b></p>`;
  }
  return out + `</div></details>`;
}

/** foldClaimsHtml(D) — F1 to F5, judged against the bars sealed before the run */
export function foldClaimsHtml(D) {
  if (!D || !D.verdicts) return '<div class="srow"><div class="d">\u2014</div><div class="nm"><b>Sealing now.</b></div></div>';
  const lab = { F1: 'energy per answer falls as the mesh folds deeper', F2: `the fall sits near ${D.prediction.target}`,
    F3: 'the fall is not bought with accuracy', F4: "the instrument's own limit is stated", F5: 'no fabricated number' };
  const why = {
    F1: `not testable on its own sealed terms, and the raw curve goes the other way: every step is above 1 (${(D.F1.raw.steps || []).map((s) => sig(s.ratio)).join(', ')})`,
    F2: `the raw mean step is ${sig(D.F2.raw.meanRatio)}, well outside the window ${D.prediction.window[0]} to ${D.prediction.window[1]} that was declared first`,
    F3: `recall ${D.curve.map((c) => fmt(c.recall * 100, 1) + '%').join(' / ')} \u2014 every fold past the first loses more than the ${D.F3.maxDropPoints} points the rule allows`,
    F4: `the package moved ${sig(D.F4.movedW)} W between idle and twelve verified busy processes: it is at its sustained limit, so work here is paid in time, not in extra watts`,
    F5: 'every figure above is read from data/fold.json and worked out again in your browser',
  };
  const state = (k) => (D.verdicts[k] === true ? 'pass' : D.verdicts[k] === null ? 'not tested' : 'red \u00b7 kept');
  const cls = (k) => (D.verdicts[k] === true ? 'cy' : 'rd');
  return Object.keys(lab).map((k) => `<div class="srow${D.verdicts[k] === true ? '' : ' red'}"><div class="d">${k}</div>`
    + `<div class="nm"><b>${esc(lab[k])}</b><span>${esc(why[k])}</span><span class="tag ${cls(k)}">${state(k)}</span></div></div>`).join('');
}
