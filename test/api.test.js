import test from 'node:test';
import assert from 'node:assert/strict';

delete process.env.GEMINI_API_KEY;
delete process.env.GROQ_API_KEY;
delete process.env.OPENROUTER_API_KEY; // never call the real API from tests
console.error = () => {};
const { POST } = await import('../api/chat.js');

const post = (body, ip = 'a') => POST(new Request('http://localhost/api/chat', {
  method: 'POST', headers: { 'x-forwarded-for': ip }, body: typeof body === 'string' ? body : JSON.stringify(body),
}));

test('answers a valid request', async () => {
  const res = await post({ messages: [{ role: 'user', text: 'Me piden el código del banco' }], lang: 'es' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.level, 'high');
  assert.ok(body.reply && body.steps.length);
});

test('tolerates a malformed state', async () => {
  for (const state of [null, 'x', { signals: 'x' }, { signals: [null, 5, { id: 1 }], exposure: [7] }]) {
    assert.equal((await post({ messages: [{ role: 'user', text: 'hola' }], state }, 'e')).status, 200);
  }
});

test('rejects bad input', async () => {
  const bad = ['{', {}, { messages: [] }, { messages: [{ role: 'system', text: 'x' }] },
    { messages: [{ role: 'user', text: ' ' }] }, { messages: [{ role: 'user', text: 'x'.repeat(2001) }] },
    { messages: [{ role: 'assistant', text: 'x' }] }, { messages: Array(31).fill({ role: 'user', text: 'x' }) }, 'null'];
  for (const body of bad) assert.equal((await post(body, 'b')).status, 400);
  assert.equal((await post('x'.repeat(80_001), 'b')).status, 413);
});

test('limits requests per address', async () => {
  let status;
  for (let i = 0; i < 41; i++) status = (await post('{', 'c')).status;
  assert.equal(status, 429);
  assert.equal((await post('{', 'd')).status, 400);
});
