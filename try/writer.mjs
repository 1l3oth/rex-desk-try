// Stands for the program an agent runs in: writes what it says and does into its journal, as src/agent-host.js does.
import { appendFileSync } from 'node:fs';
const [journal, seed] = process.argv.slice(2), words = 'The list now reads every note and puts the best match first. I looked at the order of the rows and at what happens when a title is empty. ';
const acts = [['Read', { file_path: '/work/notes/search.ts' }], ['Bash', { command: 'npm test -- search' }], ['Edit', { file_path: '/work/notes/score.ts' }], ['Grep', { pattern: 'score' }]];
let seq = 0, beat = 0, text = '', on = false, only = seed;
const say = (kind, data) => appendFileSync(journal, `${JSON.stringify({ seq: ++seq, at: Date.now(), type: 'event', kind, data })}\n`);
say('session', { sessionId: '11111111-2222-3333-4444-555555555555' });
setInterval(() => {
  if (!on) return;
  const now = only === 'steps' ? 61 + beat++ % 69 : beat++ % 130;
  if (now < 60) { text += words.slice(now * 9 % 120, now * 9 % 120 + 9); say('agent-text-partial', { text }); }
  else if (now === 60) { say('agent-text', { text }); say('context', { used: 90000 + beat }); text = ''; }
  else if (now % 18 === 10) { const [tool, input] = acts[(now / 18 | 0) % 4], id = `n${beat}`; say('agent-tool', { id, tool, input }); setTimeout(() => say('agent-tool-result', { id, text: 'fine' }), 700); }
}, 120);
process.on('message', more => { on = Boolean(more.on); only = more.only || ''; });
process.on('disconnect', () => process.exit(0));
