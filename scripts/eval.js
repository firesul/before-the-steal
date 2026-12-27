// Runs every case in eval/cases.json through the agent and reports mistakes.
//   npm run eval           uses the AI (needs a key in .env.local)
//   npm run eval -- --quick   half the cases, to save a small daily quota
//   npm run eval -- --only=es-loan,en-irs
//   npm run eval:offline   uses only the fallback rules
//
// A scam counts as caught when the level is "caution" or "high".
// A legitimate contact counts as a false alarm on those same levels.
import { readFile } from 'node:fs/promises';
import { respond } from '../src/agent.js';
import { analyse, provider } from '../src/ai.js';

const offline = process.argv.includes('--offline');
const quick = process.argv.includes('--quick');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const cases = JSON.parse(await readFile(new URL('../eval/cases.json', import.meta.url), 'utf8'))
  .filter((c, i) => (only ? only.includes(c.id) : !quick || i % 2 === 0));
if (!offline && !provider()) {
  console.error('No AI key. Add one to .env.local or run: npm run eval:offline');
  process.exit(1);
}

// The free plans limit requests and tokens per minute. Wait and try again rather
// than score the fallback rules as if they were the AI.
let waited = 0;
async function patientAnalyse(transcript) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await analyse(transcript);
    } catch (error) {
      if (attempt === 5 || !/answered 429/.test(error.message)) throw error;
      waited += 1;
      await new Promise((resolve) => setTimeout(resolve, 20_000));
    }
  }
}
const options = { analyseImpl: offline ? async () => { throw new Error('offline eval'); } : patientAnalyse };
const logError = console.error;
if (offline) console.error = () => {};

async function run(c) {
  const started = Date.now();
  let messages = [];
  let result;
  for (const text of c.messages) {
    messages = [...messages, { role: 'user', text }];
    result = await respond(messages, { ...options, state: result?.state });
    messages.push({ role: 'assistant', text: result.reply });
  }
  const flagged = result.level === 'high' || result.level === 'caution';
  return { ...c, result, ok: flagged === c.scam, ms: (Date.now() - started) / c.messages.length };
}

// Groq and OpenRouter's free plans reject bursts, so there it goes one by one.
const workers = offline || provider() === 'gemini' ? 4 : 1;
const queue = [...cases];
const results = [];
await Promise.all(Array.from({ length: workers }, async () => {
  while (queue.length) results.push(await run(queue.shift()));
}));
console.error = logError;

results.sort((a, b) => a.id.localeCompare(b.id));
for (const r of results) {
  const signs = r.result.signals.map((s) => s.id).join(', ') || '-';
  console.log(`${r.ok ? 'ok  ' : 'MISS'} ${r.id.padEnd(18)} ${r.result.level.padEnd(8)} ${String(r.result.score).padStart(3)}  ${r.result.mode.padEnd(7)} ${signs}`);
}

const scams = results.filter((r) => r.scam);
const legit = results.filter((r) => !r.scam);
const times = results.map((r) => r.ms).sort((a, b) => a - b);
console.log(`\nScams caught:  ${scams.filter((r) => r.ok).length}/${scams.length}`);
console.log(`False alarms:  ${legit.filter((r) => !r.ok).length}/${legit.length}`);
console.log(`Median reply:  ${Math.round(times[Math.floor(times.length / 2)])} ms`);
if (waited) console.log(`Paused ${waited} time(s) for the free limit, so reply times are inflated.`);
const fellBack = results.filter((r) => r.result.mode === 'offline').length;
if (!offline && fellBack) console.log(`WARNING: ${fellBack} case(s) fell back to offline rules, so this is not a pure AI result.`);
