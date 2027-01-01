// A desk as big as a real one, with one agent at work: it writes, then takes steps, over and over. Made-up data only.
import { Session } from 'node:inspector/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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
let only = '', text = '', beat = 0, working = null;
const acts = [['Read', 'Reading', { file_path: '/work/notes/search.ts' }], ['Bash', 'Running a command', { command: 'npm test -- search' }], ['Edit', 'Writing', { file_path: '/work/notes/score.ts' }], ['Grep', 'Searching', { pattern: 'score' }]];
// 120 ms is the pace at which the AI programs send their words on.
function step() {
  const now = only === 'steps' ? 61 + beat++ % 69 : beat++ % 130;
  if (now < 60) { text += words.slice(now * 9 % 120, now * 9 % 120 + 9); store.emit('partial', { runId: 'run-app', text }); desk.setActivity('run-app', 'Thinking', '', { writes: text }); }
  else if (now === 60) { store.event('run-app', 'agent-text', { text }, true); store.emit('partial', { runId: 'run-app', text, done: true }); text = ''; }
  else if (now % 18 === 10) { const [tool, verb, input] = acts[(now / 18 | 0) % 4], id = `n${beat}`; store.event('run-app', 'agent-tool', { id, tool, input }, true); desk.setActivity('run-app', verb, tool, { call: { tool, input } }); setTimeout(() => store.event('run-app', 'agent-tool-result', { id, text: 'fine' }, true), 700); }
}
const session = new Session(); session.connect(); let from;
const answers = {
  async start({ profile, steps, still }) { only = steps ? 'steps' : ''; if (!still) working ||= setInterval(step, 120); if (profile) { await session.post('Profiler.enable'); await session.post('Profiler.setSamplingInterval', { interval: 400 }); await session.post('Profiler.start'); } from = { cpu: process.cpuUsage(), at: performance.now(), profile }; },
  async stop() {
    const cpu = process.cpuUsage(from.cpu), ms = performance.now() - from.at, out = { engine: Math.round((cpu.user + cpu.system) / 10 / ms) };
    if (from.profile) out.profile = (await session.post('Profiler.stop')).profile;
    return out;
  },
  rest() { clearInterval(working); working = null; },
};
process.on('message', async ({ ask, ...more }) => { process.send({ answer: await answers[ask]?.(more) ?? null }); });
process.on('disconnect', () => process.exit(0));
process.send({ address: app.address });
