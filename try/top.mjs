// node top.mjs x.cpuprofile: what the time went to, by function (own time) and by our functions (with all below).
import { readFileSync } from 'node:fs';
const { nodes, samples, timeDeltas } = JSON.parse(readFileSync(process.argv[2], 'utf8')), by = new Map(nodes.map(node => [node.id, node])), up = new Map();
for (const node of nodes) for (const child of node.children || []) up.set(child, node.id);
const own = new Map(), all = new Map(), name = ({ callFrame: { functionName, url, lineNumber } }) => `${functionName || '?'} ${url.split('/').pop()}:${lineNumber + 1}`; let total = 0;
samples.forEach((id, index) => {
  const ms = timeDeltas[index] / 1000, seen = new Set(); let node = by.get(id); total += ms; const mine = name(node); own.set(mine, (own.get(mine) || 0) + ms);
  for (let at = id; at; at = up.get(at)) { const key = name(by.get(at)); if (!seen.has(key)) { seen.add(key); all.set(key, (all.get(key) || 0) + ms); } }
});
const show = (map, pick) => [...map].filter(pick).sort((a, b) => b[1] - a[1]).slice(0, 38).map(([key, ms]) => `${(ms / total * 100).toFixed(1).padStart(5)} % ${key}`).join('\n');
console.log(`total ${Math.round(total)} ms\nown time\n${show(own, () => true)}\n\nwith all below\n${show(all, ([key]) => !/node:|^\(/.test(key))}`);
