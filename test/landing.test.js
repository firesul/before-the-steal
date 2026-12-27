import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { STEPS } from '../public/landing.js';
import { buildSteps } from '../src/advice.js';

const read = (name) => readFile(new URL(`../public/${name}`, import.meta.url), 'utf8');

test('the landing shows the same first steps as the agent', () => {
  const exposure = { none: [], code: ['shared_code'], paid: ['paid'], app: ['installed_app'] };
  for (const [name, given] of Object.entries(exposure)) {
    for (const lang of ['es', 'en']) {
      const steps = buildSteps({ level: 'high', signals: [{ id: 'asks_code' }], exposure: given, lang });
      assert.deepEqual(STEPS[name][lang], steps.slice(0, 2), `${name} ${lang}`);
    }
  }
});

test('every text on the landing has a Spanish version', async () => {
  const [html, js] = [await read('index.html'), await read('landing.js')];
  const keys = new Set([...html.matchAll(/data-t="(\w+)"/g)].map((m) => m[1]));
  assert.ok(keys.size > 10);
  for (const key of keys) assert.match(js, new RegExp(`\\b${key}: '`), key);
});
