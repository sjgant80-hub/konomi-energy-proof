// rp.mjs — talk to the RunPod rail. The key is read from the user's own config and never printed, logged or
// passed on a command line.
import { readFileSync } from 'node:fs';
const cfg = readFileSync(`${process.env.USERPROFILE || process.env.HOME}/.runpod/config.toml`, 'utf8');
const KEY = (cfg.match(/apikey\s*=\s*["']?([^"'\s]+)/) || [])[1];
if (!KEY) { console.error('no runpod key'); process.exit(2); }
export async function gql(query, variables = {}) {
  const r = await fetch('https://api.runpod.io/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}
export async function rest(path, init = {}) {
  const r = await fetch(`https://rest.runpod.io/v1${path}`, {
    ...init, headers: { 'content-type': 'application/json', authorization: `Bearer ${KEY}`, ...(init.headers || {}) },
  });
  const txt = await r.text();
  try { return { status: r.status, json: JSON.parse(txt) }; } catch { return { status: r.status, text: txt }; }
}
if (process.argv[2] === 'stock') {
  const d = await gql(`query { gpuTypes { id displayName memoryInGb secureCloud communityCloud lowestPrice(input:{gpuCount:1}) { minimumBidPrice uninterruptablePrice } } }`);
  const rows = d.gpuTypes.filter((g) => g.lowestPrice && g.lowestPrice.uninterruptablePrice)
    .map((g) => ({ id: g.id, vram: g.memoryInGb, onDemand: g.lowestPrice.uninterruptablePrice, community: g.communityCloud, secure: g.secureCloud }))
    .sort((a, b) => a.onDemand - b.onDemand);
  console.log(JSON.stringify(rows.slice(0, 14), null, 1));
}
if (process.argv[2] === 'pods') {
  const d = await gql(`query { myself { id clientBalance pods { id name desiredStatus machine { gpuDisplayName } runtime { uptimeInSeconds ports { ip publicPort privatePort } } } } }`);
  console.log(JSON.stringify(d.myself, null, 1));
}
