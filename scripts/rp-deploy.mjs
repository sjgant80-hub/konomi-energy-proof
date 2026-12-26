import { gql } from './rp.mjs';
const CANDIDATES = process.argv.slice(2).length ? process.argv.slice(2) : [
  'NVIDIA GeForce RTX 4090','NVIDIA RTX A6000','NVIDIA GeForce RTX 3090','NVIDIA RTX A5000',
  'NVIDIA RTX 4000 Ada Generation','NVIDIA RTX A4500','NVIDIA RTX A4000','NVIDIA L4','NVIDIA L40S'];
for (const GPU of CANDIDATES) {
  for (const cloud of ['COMMUNITY','SECURE']) {
    const q = `mutation { podFindAndDeployOnDemand(input: {
      cloudType: ${cloud}, gpuCount: 1, volumeInGb: 0, containerDiskInGb: 30,
      gpuTypeId: "${GPU}", name: "konomi-energy-proof-baseline",
      imageName: "runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04",
      ports: "22/tcp", dockerArgs: "", startSsh: true
    }) { id costPerHr machine { gpuDisplayName podHostId } } }`;
    try {
      const d = await gql(q);
      const p = d.podFindAndDeployOnDemand;
      if (p && p.id) { console.log('DEPLOYED', cloud, GPU); console.log(JSON.stringify(p, null, 1)); process.exit(0); }
    } catch (e) {
      const code = /SUPPLY_CONSTRAINT/.test(e.message) ? 'no stock' : e.message.slice(0, 120);
      console.log(`  ${cloud.padEnd(9)} ${GPU.padEnd(32)} -> ${code}`);
    }
  }
}
console.log('NONE DEPLOYED');
