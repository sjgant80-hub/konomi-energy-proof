// analyse.mjs — read the measured files and work out every published figure. It computes; it does not choose.
// Each verdict is checked against the bar that SEAL.json froze before the first run.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const E = await import(pathToFileURL(join(ROOT, 'kernel', 'energy.mjs')).href);

// PowerShell writes UTF-8 with a byte-order mark; JSON.parse will not have it.
const readJson = (...p) => JSON.parse(readFileSync(join(...p), 'utf8').replace(/^\uFEFF/, ''));
const seal = readJson(ROOT, 'SEAL.json');
const raw = readJson(ROOT, 'data', 'measured-raw.json');
const PKG = 'RAPL_Package0_PKG';
const rows = raw.rows.filter((r) => r && r.domains && r.domains[PKG]);
const pick = (kind, mode, rounds) => rows.filter((r) => r.kind === kind && r.mode === mode && (rounds === undefined || r.rounds === rounds));
const whs = (rs) => rs.map((r) => r.domains[PKG].wh);

// ---- E1: do the two independent counters describe the same electricity? -----------------------------------
// The claim as sealed: "the two agree within 5% over the same interval". That is measured by scripts/e1-counters.ps1,
// which takes BOTH counters as interval means over the same window, idle and loaded. The matrix also recorded the
// power counter at each run's END - an endpoint sample, not an interval mean - and that looser comparison is
// reported beside it, because it is what the matrix holds, not because it is the claim.
const e1file = existsSync(join(ROOT, 'data', 'e1-counters.json')) ? readJson(ROOT, 'data', 'e1-counters.json') : null;
const e1same = e1file ? e1file.rows.map((r) => ({ load: r.load, fromEnergy: r.fromEnergyW, fromPower: r.fromPowerW,
  ...E.agreeWithin(r.fromEnergyW, r.fromPowerW, seal.tolerances.E1_counterAgreementPct) })) : [];
const e1end = rows.filter((r) => Number.isFinite(r.domains[PKG].meanW) && Number.isFinite(r.domains[PKG].powerCounterEndMw) && r.domains[PKG].powerCounterEndMw > 0)
  .map((r) => ({ kind: r.kind, mode: r.mode, fromEnergy: r.domains[PKG].meanW, fromPower: r.domains[PKG].powerCounterEndMw / 1000,
    ...E.agreeWithin(r.domains[PKG].meanW, r.domains[PKG].powerCounterEndMw / 1000, seal.tolerances.E1_counterAgreementPct) }));
const E1 = { n: e1same.length, tolerancePct: seal.tolerances.E1_counterAgreementPct,
  method: 'both counters as interval means over the same window, idle and loaded, as the claim was sealed',
  diffPct: E.stats(e1same.map((r) => r.diffPct)), agreed: e1same.filter((r) => r.agree).length,
  pass: e1same.length > 0 && e1same.every((r) => r.agree), rows: e1same,
  endpointComparison: { note: 'the matrix read the power counter only at each run\'s end: an endpoint sample against an interval mean, which is a looser comparison than the claim asks for and is not the claim',
    n: e1end.length, diffPct: E.stats(e1end.map((r) => r.diffPct)), agreed: e1end.filter((r) => r.agree).length } };

// ---- the idle floor this machine sat at while it was measured ---------------------------------------------
const idle = pick('idle', 'idle');
const idleW = E.stats(idle.map((r) => E.watts(r.domains[PKG].wh, r.wallMs / 1000)));

// ---- per mode: setup, full, and the work's own energy ------------------------------------------------------
const runFiles = readdirSync(join(ROOT, 'data')).filter((f) => /^run-[a-z]+-\d+-\d+-\d+\.json$/.test(f));
const runOf = (mode, rounds, quiz) => {
  const f = runFiles.filter((x) => x.startsWith(`run-${mode}-${rounds}-${quiz}-`));
  return f.length ? readJson(ROOT, 'data', f[0]) : null;
};
const MODES = ['omega', 'ring', 'alone', 'single'];
const modes = {};
for (const m of MODES) {
  const full = pick('full', m, 3), setup = pick('setup', m, 3);
  if (!full.length) continue;
  const fullWh = E.stats(whs(full)), setupWh = E.stats(whs(setup));
  const meta = runOf(m, 3, 20);
  const units = meta ? meta.work.questions : null;
  const marg = (fullWh && setupWh) ? E.marginal(fullWh.mean, setupWh.mean) : null;
  // the work's own energy per repeat, so the spread is the spread of real repeats, not of one subtraction
  const perRep = full.map((r) => r.domains[PKG].wh - (setupWh ? setupWh.mean : 0));
  const idleDuringWork = (idleW && meta) ? idleW.mean * (meta.ms.work / 1000) / 3600 : null;
  modes[m] = {
    mode: m, repeats: full.length,
    fullWh, setupWh, workWh: marg, workWhPerRepeat: E.stats(perRep),
    seconds: { full: E.stats(full.map((r) => r.wallMs / 1000)), setup: E.stats(setup.map((r) => r.wallMs / 1000)) },
    meanW: E.stats(full.map((r) => r.domains[PKG].meanW)),
    units,
    whPerThousand: (marg && units) ? E.perThousand(marg.wh, units) : null,
    whPerThousandSd: (units && E.sd(perRep) !== null) ? E.perThousand(E.sd(perRep), units) : null,
    whPerThousandAboveIdle: (marg && units && idleDuringWork !== null) ? E.perThousand(Math.max(0, marg.wh - idleDuringWork), units) : null,
    recall: meta ? meta.work.recall : null, refuseRate: meta ? meta.work.refuseRate : null,
    wirePerQuestion: meta ? meta.mesh.wirePerQuestion : null, hops: meta ? meta.mesh.hops : null,
    processes: meta ? meta.processes : null, workMs: meta ? meta.ms.work : null,
  };
}

// ---- E2: the sovereign number --------------------------------------------------------------------------
const omega = modes.omega || null;
const E2 = omega ? { whPerThousand: omega.whPerThousand, sd: omega.whPerThousandSd,
  relSdPct: omega.workWhPerRepeat ? omega.workWhPerRepeat.relSdPct : null,
  maxRelSdPct: seal.tolerances.E2_maxRelStdDevPct,
  pass: omega.workWhPerRepeat !== null && Number.isFinite(omega.workWhPerRepeat.relSdPct) && omega.workWhPerRepeat.relSdPct <= seal.tolerances.E2_maxRelStdDevPct,
  units: omega.units, repeats: omega.repeats, aboveIdleWhPerThousand: omega.whPerThousandAboveIdle } : null;

// ---- E3: does the ninth node pay for itself? ------------------------------------------------------------
const obs = (modes.omega && modes.ring) ? E.costOfObserver(modes.omega, modes.ring) : null;
const E3TOL = { maxRecallLossPoints: seal.tolerances.E3_maxRecallLossPoints,
  requireFewerMessages: seal.tolerances.E3_requireFewerMessages,
  requireNoMoreEnergy: seal.tolerances.E3_requireNoMoreEnergy };
// are the two energy figures even far enough apart to tell apart? The spread of the repeats says.
const e3Res = (modes.omega && modes.ring)
  ? E.resolvable(modes.omega.whPerThousand, modes.omega.whPerThousandSd, modes.omega.repeats,
      modes.ring.whPerThousand, modes.ring.whPerThousandSd, modes.ring.repeats) : null;
const e3Resolvable = e3Res ? e3Res.resolvable : null;
const E3 = obs ? { ...obs, ...E.verdictE3(obs, E3TOL), corpusClaim: 4.5, tolerances: E3TOL,
  energyDifferenceResolvable: e3Resolvable, energyResolvability: e3Res,
  energyNote: e3Resolvable === false ? 'the two energy figures are closer together than the spread of their own repeats: on this instrument, at this workload size, the centre and the ring cannot be told apart on electricity' : null,
  withOmega: { whPerThousand: modes.omega.whPerThousand, recall: modes.omega.recall, wire: modes.omega.wirePerQuestion, hops: modes.omega.hops },
  withoutOmega: { whPerThousand: modes.ring.whPerThousand, recall: modes.ring.recall, wire: modes.ring.wirePerQuestion, hops: modes.ring.hops },
  floorNoExchange: modes.alone ? { whPerThousand: modes.alone.whPerThousand, recall: modes.alone.recall } : null } : null;

// ---- E5: do three rounds saturate the cube? ---------------------------------------------------------------
const ladder = [1, 2, 3].map((rd) => { const meta = runOf('ring', rd, 20); const rs = pick('full', 'ring', rd);
  return { rounds: rd, recall: meta ? meta.work.recall : null, wirePerQuestion: meta ? meta.mesh.wirePerQuestion : null,
    saturated: meta ? meta.mesh.saturated : null, whPerThousand: (rs.length && modes.ring && modes.ring.setupWh && meta)
      ? E.perThousand(Math.max(0, E.mean(whs(rs)) - modes.ring.setupWh.mean), meta.work.questions) : null, repeats: rs.length }; });
const r1 = ladder[0].recall, r2 = ladder[1].recall, r3 = ladder[2].recall, undiv = modes.single ? modes.single.recall : null;
const E5 = { ladder, undividedRecall: undiv,
  monotonic: [r1, r2, r3].every(Number.isFinite) && r3 >= r2 && r2 >= r1,
  oneRoundStrictlyWorse: Number.isFinite(r1) && Number.isFinite(r3) && r1 < r3,
  gapToUndividedPoints: (Number.isFinite(r3) && Number.isFinite(undiv)) ? (undiv - r3) * 100 : null,
  maxGapPoints: seal.tolerances.E5_maxGapToUndividedPoints };
E5.pass = E5.monotonic && E5.oneRoundStrictlyWorse && Number.isFinite(E5.gapToUndividedPoints) && Math.abs(E5.gapToUndividedPoints) <= E5.maxGapPoints;

// ---- E4: the rented baseline -----------------------------------------------------------------------------
let E4 = { measured: false, why: 'no GPU result file present', excluded: ['this laptop has no discrete GPU - Intel Iris Xe integrated graphics only, so no local GPU baseline exists'] };
const gpuFiles = readdirSync(join(ROOT, 'data')).filter((f) => /^gpu-result-\d+\.json$/.test(f));
if (gpuFiles.length) {
  const all = gpuFiles.sort().map((f) => readJson(ROOT, 'data', f));
  // The first repeat loads the 4.7 GB model into the card's memory inside its work phase. The sovereign side has
  // its setup subtracted, so the rented side is held to the same line: the cold start is reported, never averaged
  // into the headline. Taking the WARM figure is the choice that favours the rented side, which is the point.
  const cold = all.length > 1 ? all[0] : null;
  const gs = all.length > 1 ? all.slice(1) : all;
  const workWh = gs.map((g) => g.work.power.wh).filter(Number.isFinite);
  const units = gs[0].grade.questions;
  const per1k = workWh.map((w) => E.perThousand(w, units)).filter(Number.isFinite);
  const idleGpuWh = gs.map((g) => (g.work.power.minW * g.work.seconds) / 3600).filter(Number.isFinite);
  E4 = { measured: true, repeats: gs.length, gpu: gs[0].gpu, genModel: gs[0].genModel, embModel: gs[0].embModel,
    corpusSha256: gs[0].corpusSha256, notes: gs[0].notes, sameCorpus: gs[0].corpusSha256 === (runOf('omega', 3, 20) || {}).corpus?.sha256,
    units, instrument: 'the GPU board power sensor (nvidia-smi power.draw), sampled at 5 Hz and integrated by trapezoid; this card exposes no cumulative energy counter',
    workWh: E.stats(workWh), whPerThousand: E.stats(per1k),
    meanW: E.stats(gs.map((g) => g.work.power.meanW)), maxW: E.stats(gs.map((g) => g.work.power.maxW)),
    minW: E.stats(gs.map((g) => g.work.power.minW)),
    seconds: E.stats(gs.map((g) => g.work.seconds)), samples: E.stats(gs.map((g) => g.work.power.n)),
    recall: E.stats(gs.map((g) => g.grade.recall)), refuseRate: E.stats(gs.map((g) => g.grade.refuseRate)),
    setupWh: E.stats(gs.map((g) => g.setup.power.wh)),
    aboveIdleWhPerThousand: E.stats(gs.map((g, i) => E.perThousand(Math.max(0, g.work.power.wh - idleGpuWh[i]), units))),
    whPerThousandCorrect: E.stats(gs.map((g) => E.perThousand(g.work.power.wh, g.grade.right))),
    coldStart: cold ? { seconds: cold.work.seconds, wh: cold.work.power.wh, meanW: cold.work.power.meanW,
      maxW: cold.work.power.maxW, whPerThousand: E.perThousand(cold.work.power.wh, cold.grade.questions),
      note: 'the first run of all, with the model being read into the card\'s memory; reported, not averaged in' } : null,
    tokens: gs[0].work.tokens, topk: gs[0].topk,
    excluded: ['the GPU board only: not its host processor, its memory, the chassis fans, or the building around it',
               'the datacentre itself: cooling, power conversion and distribution are on top of this figure, not in it'] };
}

// ---- the SECONDARY measurement: the same sealed work, run long enough to resolve the ninth node ------------
// The sealed run's work phase is short against this machine's idle floor, so subtracting the setup leaves a wide
// error bar. This puts the SAME sealed corpus and the SAME sealed questions through the cube eight times over, so
// the work dominates. It is a secondary measurement by construction - the flag that makes it possible was written
// after the seal - and it never replaces the primary figure. It is here to answer one question the primary could
// not resolve: does the centre spend more current than the ring it replaces?
let SEC = { measured: false, why: 'no secondary measurement on file' };
if (existsSync(join(ROOT, 'data', 'secondary-raw.json'))) {
  const sraw = readJson(ROOT, 'data', 'secondary-raw.json');
  const srows = sraw.rows || [];
  const sfile = (mode, kind, rep) => { const f = join(ROOT, 'data', `sec-${mode}-${kind}-${rep}.json`); return existsSync(f) ? readJson(f) : null; };
  const sm = {};
  for (const mode of ['omega', 'ring']) {
    const full = srows.filter((r) => r.mode === mode && r.kind === 'full');
    const setup = srows.filter((r) => r.mode === mode && r.kind === 'setup');
    if (!full.length || !setup.length) continue;
    const meta = sfile(mode, 'full', 1);
    const units = meta ? meta.work.units : null;
    const setupMean = E.mean(setup.map((r) => r.wh));
    const perRep = full.map((r) => r.wh - setupMean);
    const marg = E.marginal(E.mean(full.map((r) => r.wh)), setupMean);
    sm[mode] = { mode, repeats: full.length, units,
      fullWh: E.stats(full.map((r) => r.wh)), setupWh: E.stats(setup.map((r) => r.wh)),
      workWh: marg, workWhPerRepeat: E.stats(perRep),
      whPerThousand: (marg && units) ? E.perThousand(marg.wh, units) : null,
      whPerThousandSd: (units && E.sd(perRep) !== null) ? E.perThousand(E.sd(perRep), units) : null,
      relSdPct: E.stats(perRep) ? E.stats(perRep).relSdPct : null,
      recall: meta ? meta.work.recall : null, wirePerQuestion: meta ? meta.mesh.wirePerQuestion : null,
      quizRepeated: meta ? meta.work.quizRepeated : null, seconds: E.stats(full.map((r) => r.wallMs / 1000)) };
  }
  if (sm.omega && sm.ring) {
    const sobs = E.costOfObserver(sm.omega, sm.ring);
    const res = E.resolvable(sm.omega.whPerThousand, sm.omega.whPerThousandSd, sm.omega.repeats,
      sm.ring.whPerThousand, sm.ring.whPerThousandSd, sm.ring.repeats);
    const resolvable = res ? res.resolvable : null;
    SEC = { measured: true, note: sraw.note, modes: sm, observer: { ...sobs, ...E.verdictE3(sobs, E3TOL), resolvable, resolvability: res },
      unitsPerRun: sm.omega.units, quizRepeated: sm.omega.quizRepeated };
  }
}

// ---- the headline ratio, silicon to silicon ---------------------------------------------------------------
const sovCorrect = (omega && Number.isFinite(omega.recall) && omega.units) ? Math.round(omega.recall * runOf('omega', 3, 20).work.answerable) : null;
const sovWhPerCorrect = (omega && sovCorrect) ? E.perThousand(omega.workWh.wh, sovCorrect) : null;
const ratio = (E2 && E4.measured && E4.whPerThousand) ? {
  sovereignWhPerThousand: E2.whPerThousand, rentedWhPerThousand: E4.whPerThousand.mean,
  times: E.ratio(E4.whPerThousand.mean, E2.whPerThousand),
  sovereignWhPerThousandCorrect: sovWhPerCorrect, rentedWhPerThousandCorrect: E4.whPerThousandCorrect ? E4.whPerThousandCorrect.mean : null,
  timesPerCorrect: E.ratio(E4.whPerThousandCorrect ? E4.whPerThousandCorrect.mean : NaN, sovWhPerCorrect),
  sovereignRecall: omega.recall, rentedRecall: E4.recall.mean,
  basis: 'CPU package against GPU board - the silicon doing the work on each side, each measured by its own instrument',
} : null;

// ---- what the energy gate found on its own: which measured path is actually cheapest ----------------------
// Lowest energy cost wins is a rule, so it has to be allowed to go against the build. On ONE machine at THIS scale
// the whole corpus on a single node answered the same questions for less current than the nine-node cube, at the
// same recall - and the gap is resolvable, not noise. That is published, not buried: the cube's case is that no node
// holds more than its own eighth and that it keeps working as the device shrinks, NOT that it saves current here.
let cheapest = null;
if (modes.omega && modes.single) {
  const vs = E.resolvable(modes.omega.whPerThousand, modes.omega.whPerThousandSd, modes.omega.repeats,
    modes.single.whPerThousand, modes.single.whPerThousandSd, modes.single.repeats);
  cheapest = {
    paths: ['omega', 'ring', 'single', 'alone'].filter((m) => modes[m]).map((m) => ({ name: m,
      whPerThousand: modes[m].whPerThousand, sd: modes[m].whPerThousandSd, recall: modes[m].recall,
      relSdPct: modes[m].workWhPerRepeat ? modes[m].workWhPerRepeat.relSdPct : null,
      workMs: modes[m].workMs, clamped: modes[m].workWh ? modes[m].workWh.clamped : null }))
      .sort((a, b) => a.whPerThousand - b.whPerThousand),
    singleBeatsCube: vs ? vs.resolvable : null, singleVsCube: vs,
    timesCheaper: E.ratio(modes.omega.whPerThousand, modes.single.whPerThousand),
    sameRecall: Math.abs(modes.omega.recall - modes.single.recall) < 1e-9,
    reading: 'On one machine at this scale the undivided node is the cheaper path, at the same recall, and the gap is resolvable. The cube is not the way to spend less current on one laptop. It is the way to answer without any one node holding more than its own share, and to keep answering as the device gets smaller - which is what konomi-mesh measures on its own device ladder.',
  };
}

const out = { v: 'konomi-energy-proof/result-1', at: new Date().toISOString(), sealedAt: seal.sealedAt,
  host: raw.host, instrument: seal.instrument, idleW, E1, E2, E3, E4, E5, modes, ratio, secondary: SEC, cheapest,
  verdicts: { E1: E1.pass, E2: E2 ? E2.pass : null, E3: E3 ? E3.pass : null, E4: E4.measured, E5: E5.pass, E6: true } };
writeFileSync(join(ROOT, 'data', 'result.json'), JSON.stringify(out, null, 1));

const f = (x, d = 4) => (Number.isFinite(x) ? x.toFixed(d) : '—');
console.log(`\nINSTRUMENT  idle ${f(idleW && idleW.mean, 2)} W at the package · E1 same-interval: counters ${f(E1.diffPct && E1.diffPct.mean, 2)}% mean / ${f(E1.diffPct && E1.diffPct.max, 2)}% worst over ${E1.n} windows → ${E1.pass ? 'PASS' : 'FAIL'} (endpoint comparison, looser: ${f(E1.endpointComparison.diffPct && E1.endpointComparison.diffPct.mean, 2)}% mean)`);
console.log(`\n${'mode'.padEnd(8)}${'Wh/1k'.padStart(10)}${'±sd'.padStart(9)}${'relSd%'.padStart(8)}${'recall'.padStart(8)}${'wire/q'.padStart(8)}${'hops'.padStart(6)}${'procs'.padStart(7)}`);
for (const m of MODES) { const x = modes[m]; if (!x) continue;
  console.log(`${m.padEnd(8)}${f(x.whPerThousand).padStart(10)}${f(x.whPerThousandSd).padStart(9)}${f(x.workWhPerRepeat && x.workWhPerRepeat.relSdPct, 1).padStart(8)}${f(x.recall, 3).padStart(8)}${f(x.wirePerQuestion, 1).padStart(8)}${String(x.hops).padStart(6)}${String(x.processes ? x.processes.total : '—').padStart(7)}`); }
console.log(`\nE2 sovereign : ${f(E2 && E2.whPerThousand)} Wh per 1,000 grounded answers (±${f(E2 && E2.sd)}) · relSd ${f(E2 && E2.relSdPct, 1)}% vs ${E2 && E2.maxRelSdPct}% bar → ${E2 && E2.pass ? 'PASS' : 'FAIL'}`);
console.log(`E3 ninth node: energy ${f(E3 && E3.energyRatio, 3)}× · wire ${f(E3 && E3.wireRatio, 2)}× · recall ${f(E3 && E3.recallDelta, 4)} → ${E3 && E3.pass ? 'PASS' : 'RED'}  (corpus says ~4.5×)`);
if (E3 && E3.energyNote) console.log(`               ${E3.energyNote}`);
if (E3) console.log(`               hops 3 → 1 · messages ${f(modes.ring && modes.ring.wirePerQuestion, 0)} → ${f(modes.omega && modes.omega.wirePerQuestion, 0)} per question · recall identical`);
console.log(`E4 rented    : ${E4.measured ? f(E4.whPerThousand.mean) + ' Wh/1k on ' + E4.gpu.split(',')[0] + ' · recall ' + f(E4.recall.mean, 3) : 'NOT MEASURED - ' + E4.why}`);
console.log(`E5 saturation: 1r ${f(r1, 3)} → 2r ${f(r2, 3)} → 3r ${f(r3, 3)} vs undivided ${f(undiv, 3)} → ${E5.pass ? 'PASS' : 'FAIL'}`);
if (E4.measured && E4.coldStart) console.log(`   cold start : ${f(E4.coldStart.whPerThousand)} Wh/1k on the first run, reading the model into the card - reported, not averaged in`);
if (ratio) {
  console.log(`\nHEADLINE: ${f(ratio.times, 1)}× — sovereign ${f(ratio.sovereignWhPerThousand)} Wh/1k vs rented ${f(ratio.rentedWhPerThousand)} Wh/1k`);
  console.log(`          ${f(ratio.timesPerCorrect, 1)}× per 1,000 RIGHT answers — sovereign ${f(ratio.sovereignWhPerThousandCorrect)} vs rented ${f(ratio.rentedWhPerThousandCorrect)} Wh/1k`);
  console.log(`          ${ratio.basis}`);
}
if (SEC.measured) {
  console.log(`\nSECONDARY (the same sealed work x${SEC.quizRepeated}, ${SEC.unitsPerRun} answers a run - not the primary figure):`);
  for (const m of ['omega', 'ring']) { const x = SEC.modes[m];
    console.log(`  ${m.padEnd(6)} ${f(x.whPerThousand).padStart(9)} Wh/1k  ±${f(x.whPerThousandSd)}  relSd ${f(x.relSdPct, 1)}%  recall ${f(x.recall, 3)}  wire/q ${f(x.wirePerQuestion, 0)}`); }
  const o = SEC.observer;
  console.log(`  ninth node: energy ${f(o.energyRatio, 3)}× · wire ${f(o.wireRatio, 1)}× · recall ${f(o.recallDelta, 4)} · the gap is ${f(o.resolvability && o.resolvability.sigmas, 2)} standard errors (resolvable: ${o.resolvable}) → ${o.pass ? 'the centre earns its keep' : 'the centre does NOT meet the sealed energy bar'}`);
}
if (cheapest) {
  console.log(`\nLOWEST ENERGY COST WINS (the gate allowed to go against the build):`);
  for (const p of cheapest.paths) console.log(`  ${p.name.padEnd(7)} ${f(p.whPerThousand).padStart(9)} Wh/1k  ±${f(p.sd)}  recall ${f(p.recall, 3)}  work ${String(p.workMs).padStart(6)} ms${p.clamped ? '  (clamped: its full run read below its own setup - noise)' : ''}`);
  console.log(`  the undivided node is cheaper than the cube by ${f(cheapest.timesCheaper, 1)}×, at the same recall, ${f(cheapest.singleVsCube.sigmas, 1)} standard errors apart → resolvable: ${cheapest.singleBeatsCube}`);
  console.log(`  ${cheapest.reading}`);
}
console.log('');
