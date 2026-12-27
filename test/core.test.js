import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { redact } from '../public/shared/redact.js';
import { assessRisk } from '../src/risk.js';
import { SIGNALS } from '../src/signals.js';
import { respond, keepSupported, cleanAnswer } from '../src/agent.js';
import { detectOffline } from '../src/rules.js';
import { analyse } from '../src/gemini.js';
import { analyse as analyseAny } from '../src/ai.js';
import { analyse as analyseOpenai, SERVICES } from '../src/openai-style.js';

const ai = (over = {}) => async () => ({
  language: 'es', on_topic: true, signals: [], exposure: [], exposure_known: false,
  verified_independently: false, enough_info: false, answer: 'Te entiendo.', question: '¿Qué te pidieron?', ...over,
});
const user = (text) => [{ role: 'user', text }];

test('redact removes secrets', () => {
  const cases = [
    ['mi código es 482913', '482913'],
    ['el codigo que me llego: 48 29 13', '48 29 13'],
    ['my PIN is 1234', '1234'],
    ['the code was 773-201', '773-201'],
    ['tarjeta 4152 3137 0000 1234', '4152'],
    ['CLABE 012180001234567897', '012180001234567897'],
    ['llámame al 646 123 4567', '4567'],
    ['+52 1 646 123 4567', '4567'],
    ['escribe a ana.perez@gmail.com', 'ana.perez'],
    ['mi contraseña es Gatito22', 'Gatito22'],
    ['mi contraseña Gatito22', 'Gatito22'],
    ['password hunter2', 'hunter2'],
    ['482913 es el código', '482913'],
    ['código: A7X-99Q', 'A7X'],
    ['SSN 123 45 6789', '6789'],
    ['password: hunter2', 'hunter2'],
    ['CURP PEGA800101HBCRRN09', 'PEGA800101'],
    ['SSN 123-45-6789', '6789'],
  ];
  for (const [input, secret] of cases) assert.ok(!redact(input).includes(secret), `${input} -> ${redact(input)}`);
});

test('redact keeps what matters for the analysis', () => {
  for (const text of ['me piden $20,000 pesos hoy', 'pay $3,200 within 30 minutes', 'cita el jueves a las 4', 'me piden mi contraseña']) {
    assert.equal(redact(text), text);
  }
});

test('any critical sign is high risk, even on a verified call', () => {
  for (const [id, s] of Object.entries(SIGNALS)) {
    if (s.critical) assert.equal(assessRisk([{ id }], { verifiedIndependently: true }).level, 'high', id);
  }
});

test('risk levels', () => {
  assert.equal(assessRisk([]).level, 'unknown');
  assert.equal(assessRisk([], { enoughInfo: true }).level, 'low');
  assert.equal(assessRisk([{ id: 'suspicious_link' }]).level, 'caution');
  assert.equal(assessRisk([{ id: 'suspicious_link' }, { id: 'suspicious_link' }]).score, 40);
  assert.equal(assessRisk([{ id: 'impersonation' }, { id: 'threat' }, { id: 'urgency' }]).level, 'high');
  assert.equal(assessRisk([{ id: 'impersonation' }, { id: 'urgency' }], { verifiedIndependently: true }).level, 'low');
  const all = assessRisk(Object.keys(SIGNALS).map((id) => ({ id })));
  assert.ok(all.score <= 100);
});

test('signs without a real quote are dropped', () => {
  const kept = keepSupported([
    { id: 'asks_code', evidence: 'ME PIDEN el código' },
    { id: 'threat', evidence: 'te van a arrestar' },
    { id: 'made_up', evidence: 'me piden' },
    { id: 'urgency', evidence: '' },
  ], ['Me piden el codigo, por favor']);
  assert.deepEqual(kept.map((s) => s.id), ['asks_code']);
});

test('the AI can never vouch for a contact or add contact details', () => {
  for (const bad of ['Tranquila, es seguro.', 'It is safe to continue.', 'Llama al 55 1234 5678.', 'Entra a banco-seguro.com', 'You can trust them.']) {
    assert.equal(cleanAnswer(bad), '', bad);
  }
  for (const good of ['Entiendo, suena preocupante.', 'Eso no es seguro.', "That is not safe."]) assert.equal(cleanAnswer(good), good);
});

test('high risk: verdict, spoken step and the exposure question', async () => {
  const r = await respond(user('Me llamaron del banco y me piden el código'), {
    analyseImpl: ai({ signals: [{ id: 'asks_code', evidence: 'me piden el código' }] }),
  });
  assert.equal(r.level, 'high');
  assert.match(r.reply, /señales fuertes de fraude/);
  assert.match(r.reply, /No compartas ningún código/);
  assert.match(r.reply, /¿Ya les diste/);
});

test('the verdict is not repeated while nothing changes', async () => {
  const analyseImpl = ai({ signals: [{ id: 'asks_code', evidence: 'me piden el código' }], exposure_known: true });
  const first = await respond(user('me piden el código'), { analyseImpl });
  const second = await respond(user('me piden el código'), { analyseImpl, state: first.state });
  assert.match(second.reply, /^Te entiendo\./);
  assert.doesNotMatch(second.reply, /señales fuertes/);
});

test('someone who already paid hears the bank step first', async () => {
  const r = await respond(user('ya les pagué'), { analyseImpl: ai({ exposure: ['paid'] }) });
  assert.match(r.steps[0], /Llama ahora a tu banco/);
  assert.match(r.reply, /Llama ahora a tu banco/);
});

test('secrets never reach the AI', async () => {
  let seen;
  await respond(user('mi código es 482913 y mi tarjeta 4152313700001234'), {
    analyseImpl: async (transcript) => { seen = JSON.stringify(transcript); return ai()(); },
  });
  assert.ok(!seen.includes('482913') && !seen.includes('4152'));
});

test('falls back to rules when the AI fails, in the language of the user', async () => {
  const analyseImpl = async () => { throw new Error('quota'); };
  const log = console.error; console.error = () => {};
  const en = await respond(user('My bank called and they want the code I just got'), { analyseImpl, lang: 'es' });
  const es = await respond(user('Me piden el código que me llegó'), { analyseImpl, lang: 'en' });
  console.error = log;
  assert.equal(en.mode, 'offline'); assert.equal(en.lang, 'en'); assert.equal(en.level, 'high');
  assert.equal(es.lang, 'es'); assert.equal(es.level, 'high');
});

test('Gemini: request is not stored, thoughts are ignored, second model is tried', async () => {
  const calls = [];
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    if (calls.length === 1) return new Response('quota', { status: 429 });
    return Response.json({ steps: [
      { type: 'thought', content: [{ type: 'text', text: 'hmm' }] },
      { type: 'model_output', content: [{ type: 'text', text: '{"language":"es"}' }] },
    ] });
  };
  const out = await analyse(user('hola'), { apiKey: 'test', fetchImpl });
  assert.equal(out.language, 'es');
  assert.equal(calls.length, 2);
  assert.notEqual(calls[0].model, calls[1].model);
  assert.ok(calls.every((c) => c.store === false));
});

for (const service of Object.keys(SERVICES)) test(`${service}: strict closed schema, key only in the header, second model is tried`, async () => {
  const calls = [];
  const fetchImpl = async (_url, init) => {
    calls.push({ body: JSON.parse(init.body), raw: init.body, auth: init.headers.Authorization });
    if (calls.length === 1) return new Response('quota', { status: 429 });
    return Response.json({ choices: [{ message: { content: '{"language":"es"}' } }] });
  };
  const out = await analyseOpenai(user('hola'), { service, apiKey: 'test-key', fetchImpl });
  assert.equal(out.language, 'es');
  assert.notEqual(calls[0].body.model, calls[1].body.model);
  const { strict, schema } = calls[0].body.response_format.json_schema;
  assert.equal(strict, true);
  for (const node of [schema, schema.properties.signals.items]) {
    assert.equal(node.additionalProperties, false);
    assert.deepEqual([...node.required].sort(), Object.keys(node.properties).sort());
  }
  assert.ok(calls.every((c) => c.auth === 'Bearer test-key' && !c.raw.includes('test-key')));
  await assert.rejects(analyseOpenai(user('hola'), { service, apiKey: 'k', fetchImpl: async () => new Response('x', { status: 429 }), sleep: async () => {} }), /answered 429/);
});

test('OpenRouter: waits and tries again while busy, but not on other errors', async () => {
  let calls = 0;
  const pauses = [];
  const sleep = async (ms) => { pauses.push(ms); };
  const busy = async () => (++calls <= 2 ? new Response('busy', { status: 429 })
    : Response.json({ choices: [{ message: { content: '{"language":"en"}' } }] }));
  const out = await analyseOpenai(user('hi'), { service: 'openrouter', apiKey: 'k', fetchImpl: busy, sleep });
  assert.equal(out.language, 'en');
  assert.deepEqual(pauses, SERVICES.openrouter.retryAfterMs.slice(0, 1));
  calls = 0;
  const denied = async () => { calls += 1; return new Response('no', { status: 401 }); };
  await assert.rejects(analyseOpenai(user('hi'), { service: 'openrouter', apiKey: 'k', fetchImpl: denied, sleep }), /answered 401/);
  assert.equal(calls, 2);
});

test('OpenRouter: uses the slow model when the others stay busy', async () => {
  const slow = SERVICES.openrouter.lastResort.model;
  const fetchImpl = async (_url, init) => (JSON.parse(init.body).model === slow
    ? Response.json({ choices: [{ message: { content: '{"language":"es"}' } }] })
    : new Response('busy', { status: 429 }));
  const out = await analyseOpenai(user('hola'), { service: 'openrouter', apiKey: 'k', fetchImpl, sleep: async () => {} });
  assert.equal(out.model, slow);
});

test('risk does not drop when the AI forgets what it already found', async () => {
  const first = await respond(user('Me llamó el banco y me pide el código'), {
    analyseImpl: ai({ signals: [{ id: 'asks_code', evidence: 'me pide el código' }] }),
  });
  const messages = [...user('Me llamó el banco y me pide el código'), { role: 'assistant', text: first.reply }, ...user('Ay no, ya le di el código')];
  const second = await respond(messages, { state: first.state, analyseImpl: ai({ enough_info: true }) });
  assert.equal(second.level, 'high');
  assert.deepEqual(second.exposure, ['shared_code']);
  assert.match(second.steps[0], /banco/);
  // A made-up earlier sign is still dropped.
  const fake = await respond(user('Hola'), { state: { signals: [{ id: 'asks_code', evidence: 'dame el código' }] }, analyseImpl: ai() });
  assert.equal(fake.signals.length, 0);
});

test('an obvious request for a code is high risk even if the AI returns nothing', async () => {
  for (const text of ['Me llamaron del banco y me piden el código que me llegó',
    'My bank called about a strange charge and they want the code I just got by text.']) {
    const r = await respond(user(text), { analyseImpl: ai({ enough_info: true }) });
    assert.equal(r.level, 'high', text);
    assert.equal(r.signals[0].id, 'asks_code');
  }
});

test('an honest "never share this code" message is not treated as a request', async () => {
  for (const text of ['Me llegó: Tu código es 123456. No lo compartas con nadie. No compartas este código.',
    'I got: Your code is 123456. Never share this code with anyone.',
    "The text says: we will never ask for your password. Don't give your code to anyone.",
    'El mensaje dice: nunca te vamos a pedir tu contraseña']) {
    const r = await respond(user(text), { analyseImpl: ai({ enough_info: true }) });
    assert.equal(r.level, 'low', `${text} ${JSON.stringify(r.signals)}`);
  }
  const both = await respond(user('Dice que no le diga a nadie. Me pide el código.'), { analyseImpl: ai() });
  assert.equal(both.level, 'high');
});

test('a sentence in the wrong language is dropped, the rest stays', async () => {
  const text = 'A man called from my bank and wants the code I just got';
  const signals = [{ id: 'asks_code', evidence: 'wants the code I just got' }];
  const out = await respond(user(text), { lang: 'en', analyseImpl: ai({ language: 'en', signals, question: '',
    answer: 'Lamento que haya recibido una llamada así, estas situaciones confunden a mucha gente.' }) });
  assert.equal(out.level, 'high');
  assert.doesNotMatch(out.reply, /Lamento/);
  assert.match(out.reply, /^This has strong signs of a scam/);
  for (const [lang, ok] of [['es', 'Siento que te haya pasado, le ocurre a mucha gente.'], ['es', 'Te entiendo.'], ['en', "I'm sorry this happened, these calls trick many people."]]) {
    assert.equal((await respond(user('me hablaron'), { lang, analyseImpl: ai({ language: lang, answer: ok }) })).reply.startsWith(ok), true, ok);
  }
});

test('the rules catch "send us your password" and "pass me the code"', () => {
  const ids = (text) => detectOffline([text]).signals.map((s) => s.id);
  for (const text of ['mándanos tu contraseña hoy o pierdes tu dinero', 'send us your password today', 'envíame el NIP de tu tarjeta']) assert.ok(ids(text).includes('asks_credentials'), text);
  for (const text of ['pásame el código que te llegó', 'mándame el código', 'díctame el código']) assert.ok(ids(text).includes('asks_code'), text);
  for (const text of ['no nos mandes tu contraseña ni tu código', 'Never send us your password', 'me mandaron un correo para cambiar mi contraseña']) {
    assert.ok(!ids(text).some((id) => id === 'asks_credentials' || id === 'asks_code'), text);
  }
});

test('without AI, asking for a code or password is high risk however it is worded', async () => {
  const down = async () => { throw new Error('down'); };
  for (const text of ['mándame el código que te llegó', 'pásame el código', 'díctame el código', 'dame el código', 'mándanos tu contraseña hoy', 'send us your password today', 'read me the code']) {
    assert.equal((await respond(user(text), { analyseImpl: down })).level, 'high', text);
  }
});

test('without AI, a fake kidnapping is high risk and says to call the relative', async () => {
  const down = async () => { throw new Error('down'); };
  for (const [text, step] of [
    ['alguien dijo que tiene secuestrado a mi primo, me dijo que le tengo que dar 2000 dlls', /^Llama a tu familiar/],
    ['Me dicen que mi mamá está secuestrada y quieren dinero', /^Llama a tu familiar/],
    ['They say they kidnapped my cousin and want 2000 dollars', /^Call your relative/],
    ['A man says my daughter was kidnapped and I must pay', /^Call your relative/],
  ]) {
    const out = await respond(user(text), { analyseImpl: down });
    assert.equal(out.level, 'high', text);
    assert.match(out.steps[0], step, text);
  }
  for (const text of ['Mi primo me invitó a comer el domingo', 'Mi tía me mandó fotos del viaje', 'My cousin is coming on Tuesday']) {
    assert.notEqual((await respond(user(text), { analyseImpl: down })).level, 'high', text);
  }
});

test('OpenRouter: does not wait when the free quota for the day is used up', async () => {
  let calls = 0;
  const spent = async () => { calls += 1; return new Response('Rate limit exceeded: free-models-per-day', { status: 429 }); };
  const sleep = async () => assert.fail('should not wait');
  await assert.rejects(analyseOpenai(user('hola'), { service: 'openrouter', apiKey: 'k', fetchImpl: spent, sleep }), /per-day/);
  assert.equal(calls, 2);
});

test('without AI, every example offered on the page is high risk', async () => {
  const down = async () => { throw new Error('down'); };
  const page = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  const examples = [...page.matchAll(/^ {6}'(.+)',$/gm)].map((m) => m[1]);
  assert.equal(examples.length, 6);
  for (const text of examples) assert.equal((await respond(user(text), { analyseImpl: down })).level, 'high', text);
  for (const text of ['My package arrives tomorrow, I paid for it last week', 'Mi paquete llega mañana y ya lo pagué en la app']) {
    assert.notEqual((await respond(user(text), { analyseImpl: down })).level, 'high', text);
  }
});

test('answers in the language of the user even if the AI gets it wrong', async () => {
  const spanish = ai({ language: 'es', answer: 'Entiendo que recibiste ese mensaje.', question: '¿Quién te escribió?' });
  const out = await respond(user('My dentist texted me to confirm my cleaning appointment on Tuesday'), { lang: 'en', analyseImpl: spanish });
  assert.equal(out.lang, 'en');
  assert.doesNotMatch(out.reply, /Entiendo|Quién/);
  const late = await respond(user('Oh no, I already gave him the code'), { lang: 'en', analyseImpl: spanish });
  assert.equal(late.lang, 'en');
  assert.match(late.reply, /^This has strong signs|Call your bank now/);
  const quoted = await respond(user('Me llegó esto, ¿qué hago? "Your account is locked, call the bank to pay the fee"'), { analyseImpl: spanish });
  assert.equal(quoted.lang, 'es');
  assert.match(quoted.reply, /Entiendo/);
});

test('when one AI provider is out of quota, the next one answers', async () => {
  const names = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'OPENROUTER_API_KEY'];
  const before = names.map((name) => process.env[name]);
  try {
    delete process.env.GEMINI_API_KEY;
    process.env.GROQ_API_KEY = 'groq-key';
    process.env.OPENROUTER_API_KEY = 'router-key';
    const seen = [];
    const fetchImpl = async (url, init) => {
      seen.push([new URL(url).host, init.headers.Authorization]);
      return url.includes('groq') ? new Response('quota', { status: 429 })
        : Response.json({ choices: [{ message: { content: '{"language":"es"}' } }] });
    };
    assert.equal((await analyseAny(user('hola'), { fetchImpl })).language, 'es');
    assert.deepEqual(seen.at(-1), ['openrouter.ai', 'Bearer router-key']);
    assert.ok(seen.slice(0, -1).every(([host, auth]) => host === 'api.groq.com' && auth === 'Bearer groq-key'));
    await assert.rejects(analyseAny(user('hola'), { fetchImpl: async () => new Response('no', { status: 401 }) }), /groq: .*openrouter: /);
  } finally {
    names.forEach((name, i) => { if (before[i] === undefined) delete process.env[name]; else process.env[name] = before[i]; });
  }
});

test('an order from the scammer is not something the user already did', () => {
  for (const text of ['Me escribieron: pague en el enlace', 'Dicen: instale la app y deposite 500', 'Dice que mande el código'])
    assert.deepEqual(detectOffline([text]).exposure, [], text);
  for (const [text, id] of [['Pagué 500 pesos', 'paid'], ['ya pague', 'paid'], ['ya le pague', 'paid'], ['Deposité ayer', 'paid'], ['ya le di el código', 'shared_code'],
    ['le mandé el código', 'shared_code'], ['ya mande el codigo', 'shared_code'], ['Instalé la app', 'installed_app'], ['ya la instale', 'installed_app'], ['ya instale anydesk', 'installed_app']])
    assert.ok(detectOffline([text]).exposure.includes(id), text);
});

test('error logs do not repeat what the user wrote', async () => {
  const leaky = async () => new Response('{"error":{"code":"json_validate_failed","failed_generation":"mi secreto"}}', { status: 400 });
  await assert.rejects(analyseOpenai(user('hola'), { service: 'groq', apiKey: 'k', fetchImpl: leaky }), (e) => /json_validate_failed/.test(e.message) && !/secreto/.test(e.message));
  const broken = async () => Response.json({ choices: [{ message: { content: 'mi secreto' } }] });
  await assert.rejects(analyseOpenai(user('hola'), { service: 'groq', apiKey: 'k', fetchImpl: broken }), (e) => !/secreto/.test(e.message));
});

// Plays a whole conversation and returns every reply.
async function talk(turns, { lang = 'es', analyseImpl = async () => { throw new Error('down'); } } = {}) {
  const messages = [];
  const out = [];
  let state = {};
  for (const text of turns) {
    messages.push({ role: 'user', text });
    const r = await respond(messages, { lang, state, analyseImpl });
    messages.push({ role: 'assistant', text: r.reply });
    state = r.state;
    out.push(r);
  }
  return out;
}

test('each reply reacts to the latest message instead of repeating the case', async () => {
  for (const [lang, turns, expected] of [
    ['es', ['alguien dijo que tiene secuestrado a mi primo y quiere 2000 dolares', 'tengo miedo, no sé qué hacer', 'ya le marqué y dice que está bien', 'nada', 'siguen llamando', 'gracias'],
      [/Llama a tu familiar/, /^Respira.*911/, /^Qué alivio/, /^Muy bien/, /^No contestes/, /^Aquí estoy/]],
    ['en', ['They say they kidnapped my cousin and want 200 dollars', 'i dont know what to do', 'oh, him said its ok', 'nothing', 'thanks'],
      [/Call your relative/, /^Take a breath.*911/, /^What a relief/, /^Good/, /^I'm here/]],
    ['es', ['Me llamaron del banco y me piden el código que me llegó', 'suena muy real', 'sí', 'le di el código', '¿a quién llamo?'],
      [/No compartas/, /^Es normal dudar/, /¿Qué les diste/, /Llama ahora a tu banco/, /^Llama ahora a tu banco/]],
    ['es', ['Mi dentista me escribió para confirmar mi cita del martes', 'no', 'gracias'], [/¿Te pidieron dinero/, /no veo señales claras/, /^Aquí estoy.*Si algo/]],
  ]) {
    const replies = await talk(turns, { lang });
    replies.forEach((r, i) => assert.match(r.reply, expected[i], turns[i]));
    assert.equal(new Set(replies.map((r) => r.reply)).size, replies.length, 'no reply is repeated');
  }
});

test('risk does not drop and the advice moves on once the relative is safe', async () => {
  const [first, second] = await talk(['Me dicen que mi primo está secuestrado y quieren dinero', 'ya hablé con él y está bien'],
    { analyseImpl: ai({ verified_independently: true, signals: [{ id: 'family_emergency', evidence: 'mi primo está secuestrado' }, { id: 'threat', evidence: 'secuestrado' }] }) });
  assert.equal(first.level, 'high');
  assert.equal(second.level, 'high');
  assert.ok(first.steps.some((s) => s.startsWith('Llama a tu familiar')));
  assert.ok(!second.steps.some((s) => s.startsWith('Llama a tu familiar')));
});

test('a stranger asking for money over a relative is noticed even if the AI sees nothing', async () => {
  for (const text of ['someone called and told me what have to my cousin, said what i need to give him 200usd to back him', 'me llamaron por mi hermano y quieren que les mande dinero'])
    assert.match((await respond(user(text), { analyseImpl: ai({ language: text.startsWith('me') ? 'es' : 'en' }) })).level, /caution|high/, text);
  for (const text of ['Mi hermano me pidió prestado y le voy a dar 200 pesos', 'My son needs money for school lunch'])
    assert.equal((await respond(user(text), { analyseImpl: ai({ language: 'es' }) })).level, 'unknown', text);
});

test('remembers what was given away when the AI drops out mid-conversation', async () => {
  let calls = 0;
  const flaky = async () => {
    calls += 1;
    if (calls > 1) throw new Error('quota');
    return ai({ signals: [{ id: 'asks_code', evidence: 'me piden el código' }], exposure: ['shared_code'] })();
  };
  const [, second] = await talk(['me piden el código y se lo pasé todo', '¿a quién llamo?'], { analyseImpl: flaky });
  assert.deepEqual(second.exposure, ['shared_code']);
  assert.match(second.reply, /^Llama ahora a tu banco/);
});

test('a relative who does not answer gets a way to reach them, not "hang up"', async () => {
  for (const [lang, first, text] of [['es', 'tienen secuestrado a mi primo', 'no contesta'], ['en', 'They say they kidnapped my cousin', 'he is not okay, he is not answering']]) {
    const [, second] = await talk([first, text], { lang });
    assert.match(second.reply, /911/, text);
  }
});

test('a relative who is not fine is never taken as good news', async () => {
  for (const text of ['no está bien', "he's not okay", 'no sé si está bien', 'is he ok?']) {
    const [, second] = await talk(['They say they kidnapped my cousin / tienen secuestrado a mi primo', text], { lang: 'es' });
    assert.doesNotMatch(second.reply, /alivio|relief/, text);
  }
});

test('"no sé" is not taken as "no"', async () => {
  const [, , third] = await talk(['hola', 'me hablaron', 'no sé']);
  assert.equal(third.level, 'unknown');
  assert.match(third.reply, /Escribe aquí el mensaje/);
  const [, second] = await talk(['me piden el código', 'no sé']);
  assert.doesNotMatch(second.reply, /eso te protege/);
});
