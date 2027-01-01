// node trace-top.mjs trace.json: per drawn picture, how often each thing of the graphics part happens and how long it takes.
import { readFileSync } from 'node:fs';
const { traceEvents } = JSON.parse(readFileSync(process.argv[2], 'utf8')), names = new Map(traceEvents.filter(one => one.name === 'process_name').map(one => [one.pid, one.args.name]));
const gpu = [...names].filter(([, name]) => /GPU/i.test(name)).map(([pid]) => pid), mine = traceEvents.filter(one => gpu.includes(one.pid)), drawn = mine.filter(one => /DrawAndSwap$|DirectRenderer::DrawFrame/.test(one.name) && one.ph !== 'E').length || 1;
const sum = new Map(); for (const one of mine) { if (!['X', 'B'].includes(one.ph)) continue; const was = sum.get(one.name) || { n: 0, ms: 0 }; was.n++; was.ms += (one.tdur || one.dur || 0) / 1000; sum.set(one.name, was); }
console.log('pictures', drawn); for (const [name, { n, ms }] of [...sum].sort((a, b) => b[1].ms - a[1].ms).slice(0, 60)) console.log(`${(n / drawn).toFixed(1).padStart(7)} x  ${(ms / drawn).toFixed(2).padStart(7)} ms  ${name}`);
const one = mine.find(each => /DrawFrame/.test(each.name) && each.args && Object.keys(each.args).length); if (one) console.log(JSON.stringify(one.args).slice(0, 1500));
