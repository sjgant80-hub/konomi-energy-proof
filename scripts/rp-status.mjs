import { gql } from './rp.mjs';
const id = process.argv[2];
const d = await gql(`query { pod(input:{podId:"${id}"}) { id name desiredStatus costPerHr machine { gpuDisplayName } runtime { uptimeInSeconds ports { ip isIpPublic privatePort publicPort type } gpus { id gpuUtilPercent memoryUtilPercent } } } }`);
const p = d.pod;
console.log(JSON.stringify({ id: p.id, status: p.desiredStatus, cost: p.costPerHr, gpu: p.machine.gpuDisplayName,
  up: p.runtime?.uptimeInSeconds ?? null, ports: p.runtime?.ports ?? null }, null, 1));
