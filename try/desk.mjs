// A desk as big as a real one, with one agent at work: it writes, then takes steps, over and over. Made-up data only.
import { Session } from 'node:inspector/promises';
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const need = file => import(pathToFileURL(path.join(process.cwd(), file)).href);
const { activityDesk, ago } = await need('test/activity-desk.js'), { thisComputer } = await need('src/store.js');
const app = await activityDesk(), { store, desk } = app;
const words = 'The list now reads every note and puts the best match first. I looked at the order of the rows and at what happens when a title is empty. ';
const put = (kind, id, value) => store.put(kind, id, { id, ...value });
store.transaction(() => {
  for (let index = 0; index < 36; index++) {
    put('run', `run-a${index}`, { role: 'specialist', specialistId: `a${index}`, computer: thisComputer(), title: `Helper ${index}`, provider: index % 3 ? 'claude' : 'codex', state: 'finished', createdAt: ago(3000 + index), taskIds: [], lastText: words.repeat(3) });
    put('specialist', `a${index}`, { kind: 'specialist', name: `Helper ${index}`, slug: `a${index}`, projectSlug: index % 4 ? 'notes' : 'site', purpose: words, provider: 'claude', runId: `run-a${index}`, createdAt: ago(3000), updatedAt: ago(300) });
  }
  for (let index = 0; index < 260; index++) put('run', `old-${index}`, { role: 'task', computer: thisComputer(), title: `Older work ${index}`, provider: 'claude', state: 'completed', createdAt: ago(5000 + index * 7), taskIds: [`t${index}`], workNotes: { goal: words, next: words, done: [words, words] } });
  for (let index = 0; index < 1100; index++) put('task', `t${index}`, { local: true, active: index < 700, taskNumber: `L${index}`, title: `Task number ${index} of the notes app`, description: words.repeat(4), status: index < 3 ? 'done' : ['todo', 'todo', 'in_progress', 'backlog'][index % 4], assignee: `a${index % 36}`, projectSlug: index % 4 ? 'notes' : 'site', priority: 'normal', createdAt: ago(9000 - index), updatedAt: ago(4000 - index), moves: [] });
  for (let index = 0; index < 600; index++) put('artifact', `f${index}`, { runId: `run-a${index % 36}`, file: `picture-${index}.png`, title: `Picture ${index}`, note: words, kind: 'screenshot', createdAt: ago(8000 - index) });
  for (let index = 0; index < 300; index++) put('team-task', `tt${index}`, { managerId: 'app', managerRunId: 'run-app', managerName: 'App Agent', workerId: 'review', workerName: 'Code Reviewer', runId: 'run-review', title: `Handed on ${index}`, task: words.repeat(4), state: 'canceled', createdAt: ago(7000 - index), startedAt: ago(7000 - index), endedAt: ago(6990 - index), answer: words.repeat(6) });
});
for (let index = 0; index < 1500; index++) app.event('app', 900 - index * .5, index % 9 ? 'agent-tool' : 'agent-text', index % 9 ? { id: `o${index}`, tool: 'Read', input: { file_path: `/work/notes/file-${index}.ts` } } : { text: words.repeat(1 + index % 4) });
app.work({}); app.now();
// The agent's words come the real way: out of the journal of a program of its own, read by src/hosts.js.
const folder = path.join(store.directory, 'made-up'); mkdirSync(folder, { recursive: true }); const journal = path.join(folder, 'run.jsonl'), stateFile = path.join(folder, 'run.state.json'); writeFileSync(journal, '');
const here = path.dirname(fileURLToPath(import.meta.url)), writer = fork(path.join(here, 'writer.mjs'), [journal], { execArgv: [] }); writeFileSync(stateFile, JSON.stringify({ pid: writer.pid, port: 1 }));
store.saveConfig({ ...store.publicConfig(), repositories: ['src', 'test', 'public', 'docs', 'ui', 'scripts', 'lint', 'desktop'].map(name => ({ name, path: path.join(process.cwd(), name), plain: true })) });
desk.mcpUrl ||= `${app.address}/mcp`;
store.put('run', 'run-app', { ...store.get('run', 'run-app'), state: 'running', reattach: 'host', sessionId: '11111111-2222-3333-4444-555555555555', instructions: words.repeat(60), workNotes: { goal: words, next: words, done: Array(12).fill(words) }, earlierSessions: Array(20).fill({ id: '11111111-2222-3333-4444-555555555555', at: ago(900), title: words }),
  host: { pid: writer.pid, port: 1, key: 'made-up', journal, stateFile, offset: 0, asks: [], letters: true, reads: true } });
desk.reattachHosts();
const counts = {}, count = (name, by = 1) => { counts[name] = (counts[name] || 0) + by; };
store.on('change', change => count(`change ${change?.kind}`));
for (const name of ['write', 'end']) { const own = ServerResponse.prototype[name]; ServerResponse.prototype[name] = function (chunk, ...more) { const asked = String(this.req?.url || '').split('?')[0].replace(/run-[a-z0-9]+/, ':id'); if (name === 'end') count(`answers ${asked}`); if (chunk?.length) count(`KB ${asked}`, chunk.length / 1024); return own.call(this, chunk, ...more); }; }
let working = false;
const session = new Session(); session.connect(); let from;
const answers = {
  async start({ profile, steps, still }) { if (!still) { working = true; writer.send({ on: true, only: steps ? 'steps' : '' }); } for (const name of Object.keys(counts)) delete counts[name]; if (profile) { await session.post('Profiler.enable'); await session.post('Profiler.setSamplingInterval', { interval: 400 }); await session.post('Profiler.start'); } from = { cpu: process.cpuUsage(), at: performance.now(), profile }; },
  async stop() {
    const cpu = process.cpuUsage(from.cpu), ms = performance.now() - from.at, out = { engine: Math.round((cpu.user + cpu.system) / 10 / ms) };
    out.seconds = Math.round(ms / 1000); out.state = store.get('run', 'run-app').state; out.counts = Object.fromEntries(Object.entries(counts).map(([name, many]) => [name, Math.round(many / ms * 10000) / 10]).sort((a, b) => b[1] - a[1]));
    if (from.profile) out.profile = (await session.post('Profiler.stop')).profile;
    return out;
  },
  rest() { working = false; writer.send({ on: false }); },
};
process.on('message', async ({ ask, ...more }) => { process.send({ answer: await answers[ask]?.(more) ?? null }); });
process.on('disconnect', () => { writer.kill(); process.exit(0); });
process.send({ address: app.address });
