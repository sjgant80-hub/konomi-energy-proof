// rapl.mjs — read the processor's own energy counters from inside a running measurement.
// One long-lived PowerShell reader is started; each read is a pipe write and a line back, so a phase boundary can
// be marked without launching a process inside the window being measured.
//
// Units were established on this machine by scripts/calibrate.ps1 and are not assumed: energy in picowatt-hours,
// power in milliwatts, time in milliseconds.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
export const PWH_TO_WH = 1e-12;

export async function open() {
  const p = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(HERE, 'rapl-server.ps1')],
    { stdio: ['pipe', 'pipe', 'inherit'] });
  const rl = createInterface({ input: p.stdout });
  const queue = [];
  rl.on('line', (l) => { const w = queue.shift(); if (w) w(l); });
  const next = () => new Promise((res) => queue.push(res));
  // the server prints READY unprompted: do NOT write anything first, or it answers an extra line and every
  // later read returns the previous one, one behind for the rest of the run.
  const first = next();
  const ready = await Promise.race([first, new Promise((_, rj) => setTimeout(() => rj(new Error('the energy reader did not start')), 30000))]);
  if (String(ready).trim() !== 'READY') throw new Error(`the energy reader said: ${ready}`);
  let closed = false;
  return {
    /** read() → the counters now, or null when the reader cannot answer */
    async read() {
      if (closed) return null;
      const w = next();
      p.stdin.write('r\n');
      const line = await w;
      try { const j = JSON.parse(line); return j.ok ? j : null; } catch { return null; }
    },
    /** cost() → what one read costs, measured: the energy between two reads taken back to back */
    async cost() {
      const a = await this.read(), b = await this.read();
      if (!a || !b) return null;
      return { wh: (b.RAPL_Package0_PKG.energy - a.RAPL_Package0_PKG.energy) * PWH_TO_WH, ms: b.at - a.at };
    },
    close() { closed = true; try { p.stdin.write('quit\n'); } catch {} setTimeout(() => { try { p.kill(); } catch {} }, 200); },
  };
}

/** span(a, b, domain) → what was spent between two readings */
export function span(a, b, domain = 'RAPL_Package0_PKG') {
  if (!a || !b || !a[domain] || !b[domain]) return null;
  const wh = (b[domain].energy - a[domain].energy) * PWH_TO_WH;
  const ms = b.at - a.at;
  return { wh, ms, meanW: ms > 0 ? wh * 3600 / (ms / 1000) : null };
}
