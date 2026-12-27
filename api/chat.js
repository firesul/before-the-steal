import { respond } from '../src/agent.js';

const MAX_MESSAGES = 30;
const MAX_CHARS = 2000;
const MAX_BODY = 80_000;
const PER_MINUTE = 10;

// Best effort: each server instance counts on its own. It stops a stuck client
// or a casual abuser, not a determined one.
const hits = new Map();
function tooMany(ip) {
  const minute = Math.floor(Date.now() / 60_000);
  const entry = hits.get(ip);
  if (!entry || entry.minute !== minute) {
    if (hits.size > 5000) hits.clear();
    hits.set(ip, { minute, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > PER_MINUTE;
}

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

function parse(body) {
  const messages = body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) return null;
  for (const m of messages) {
    if (!m || !['user', 'assistant'].includes(m.role)) return null;
    if (typeof m.text !== 'string' || !m.text.trim() || m.text.length > MAX_CHARS) return null;
  }
  if (messages.at(-1).role !== 'user') return null;
  const exposure = Array.isArray(body.state?.exposure) ? body.state.exposure.filter((x) => typeof x === 'string') : [];
  const signals = Array.isArray(body.state?.signals)
    ? body.state.signals.filter((s) => typeof s?.id === 'string' && typeof s?.evidence === 'string').slice(0, 20) : [];
  return {
    messages: messages.map(({ role, text }) => ({ role, text })),
    lang: body.lang === 'en' ? 'en' : 'es',
    state: {
      level: body.state?.level, exposure, signals,
      relativeOk: body.state?.relativeOk === true, exposureKnown: body.state?.exposureKnown === true,
    },
  };
}

export async function POST(request) {
  // Other websites must not spend the AI quota through their visitors' browsers.
  if (request.headers.get('sec-fetch-site') === 'cross-site') return json({ error: 'forbidden' }, 403);

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (tooMany(ip)) return json({ error: 'too_many_requests' }, 429);

  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: 'too_large' }, 413);

  let input = null;
  try { input = parse(JSON.parse(raw)); } catch { /* handled below */ }
  if (!input) return json({ error: 'invalid_request' }, 400);

  return json(await respond(input.messages, input));
}
