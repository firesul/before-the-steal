import { redact } from '/shared/redact.js';

const COPY = {
  es: {
    title: '¿Una llamada o un mensaje raro?',
    lead: 'Cuéntame qué pasó antes de pagar, contestar o dar algún dato. Te digo qué señales veo y qué hacer.',
    examples: [
      'Me llamaron del banco, dicen que hay un cargo raro y me piden el código que me llegó por mensaje.',
      'Me escribió mi sobrino de un número nuevo, dice que tuvo un accidente y necesita dinero urgente.',
      'Me llegó un mensaje de que mi paquete está detenido y debo pagar en un enlace.',
    ],
    label: 'Cuéntame qué pasó', placeholder: 'Escribe o pega el mensaje aquí', send: 'Enviar',
    waiting: 'Revisando…', error: 'No pude responder. Revisa tu conexión y vuelve a enviarlo. Mientras tanto, no pagues ni des datos.',
    busy: 'Son muchos mensajes seguidos. Espera un minuto y vuelve a intentar.',
    full: 'Esta conversación ya es muy larga. Empieza un caso nuevo para continuar.',
    privacy: 'Antes de enviar tu mensaje quitamos códigos, contraseñas, tarjetas, teléfonos y correos. Lo demás lo analiza un servicio externo de IA. Before the Steal orienta; no sustituye a tu banco ni a la policía.',
    eyebrow: 'Nivel de riesgo',
    levels: { high: 'Alto: parece fraude', caution: 'Medio: ten cuidado', low: 'Bajo: sin señales claras', unknown: '' },
    steps: 'Qué hacer ahora', signals: 'Por qué lo digo', contacts: 'A quién acudir',
    offline: 'La IA no está disponible. Estoy revisando solo con reglas básicas, así que puedo pasar algo por alto.',
    restart: 'Empezar otro caso', speak: 'Escuchar', other: 'English',
    jump: { high: 'Riesgo alto. Ver qué hacer', caution: 'Riesgo medio. Ver qué hacer', low: 'Riesgo bajo. Ver detalles', unknown: 'Ver qué hacer' },
  },
  en: {
    title: 'Got a strange call or message?',
    lead: "Tell me what happened before you pay, reply or share anything. I'll tell you which warning signs I see and what to do.",
    examples: [
      'My bank called about a strange charge and they want the code I just got by text.',
      'My grandson texted from a new number. He says he had an accident and needs money right now.',
      'I got a text saying my package is on hold and I have to pay on a link.',
    ],
    label: 'Tell me what happened', placeholder: 'Type or paste the message here', send: 'Send',
    waiting: 'Checking…', error: "I couldn't answer. Check your connection and send it again. Meanwhile, don't pay or share anything.",
    busy: 'Too many messages in a row. Wait a minute and try again.',
    full: 'This conversation is very long. Start a new case to continue.',
    privacy: 'Before your message is sent we remove codes, passwords, cards, phone numbers and emails. An outside AI service analyses the rest. Before the Steal gives guidance; it does not replace your bank or the police.',
    eyebrow: 'Risk level',
    levels: { high: 'High: looks like a scam', caution: 'Medium: be careful', low: 'Low: no clear signs', unknown: '' },
    steps: 'What to do now', signals: 'Why I say so', contacts: 'Who can help',
    offline: 'The AI is unavailable. I am checking with basic rules only, so I may miss something.',
    restart: 'Start another case', speak: 'Listen', other: 'Español',
    jump: { high: 'High risk. See what to do', caution: 'Medium risk. See what to do', low: 'Low risk. See details', unknown: 'See what to do' },
  },
};

// Sources: condusef.gob.mx, consumer.ftc.gov (checked 2026-12-23).
const CONTACTS = {
  es: [
    ['Tu banco', 'el número al reverso de tu tarjeta'],
    ['CONDUSEF', '55 5340 0999', 'tel:+525553400999'],
    ['Guardia Nacional (México)', '088', 'tel:088'],
    ['Emergencias', '911', 'tel:911'],
  ],
  en: [
    ['Your bank', 'the number on the back of your card'],
    ['FTC (US)', 'ReportFraud.ftc.gov', 'https://reportfraud.ftc.gov/'],
    ['FTC by phone', '877-382-4357', 'tel:+18773824357'],
    ['Emergencies', '911', 'tel:911'],
  ],
};

const $ = (id) => document.getElementById(id);
const layout = document.querySelector('.layout');
const asked = new URLSearchParams(location.search).get('lang');
let lang = ['es', 'en'].includes(asked) ? asked : navigator.language?.startsWith('en') ? 'en' : 'es';
let messages = [];
let state = {};
let last = null;
let busy = false;
let speaking = false;
let session = 0;

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function renderCopy() {
  const c = COPY[lang];
  document.documentElement.lang = lang;
  $('title').textContent = c.title;
  $('lead').textContent = c.lead;
  $('text-label').textContent = c.label;
  $('text').placeholder = c.placeholder;
  $('send').textContent = c.send;
  $('privacy').textContent = c.privacy;
  $('lang').textContent = c.other;
  $('speak').textContent = c.speak;
  $('restart').textContent = c.restart;
  $('examples').replaceChildren(...c.examples.map((text) => {
    const button = el('button', text);
    button.type = 'button';
    button.onclick = () => send(text);
    return button;
  }));
  if (last) renderPanel(last);
}

function renderPanel(result) {
  const show = result.level !== 'unknown' || result.steps.length > 0;
  const c = COPY[lang];
  $('panel').hidden = !show;
  $('jump').hidden = !show;
  $('jump').textContent = c.jump[result.level];
  $('mode').hidden = result.mode !== 'offline';
  $('mode').textContent = c.offline;
  layout.dataset.level = result.level;
  if (!show) return;
  $('verdict-eyebrow').textContent = c.eyebrow;
  $('verdict').textContent = c.levels[result.level];
  $('meter').setAttribute('aria-valuenow', result.score);
  $('meter').setAttribute('aria-label', c.eyebrow);
  $('meter').firstElementChild.style.width = `${Math.max(result.score, 4)}%`;
  $('steps-title').textContent = c.steps;
  $('steps').replaceChildren(...result.steps.map((s) => {
    const li = el('li');
    li.append(el('span', s));
    return li;
  }));
  $('signals-block').hidden = result.signals.length === 0;
  $('signals-title').textContent = c.signals;
  $('signals').replaceChildren(...result.signals.map((s) => {
    const li = el('li', s.label);
    li.append(el('q', s.evidence));
    return li;
  }));
  $('contacts-title').textContent = c.contacts;
  $('contacts').replaceChildren(...CONTACTS[lang].map(([name, value, href]) => {
    const li = el('li', `${name}: `);
    const target = el(href ? 'a' : 'span', value);
    if (href) target.href = href;
    li.append(target);
    return li;
  }));
}

function bubble(text, className) {
  const li = el('li', text, className);
  $('messages').append(li);
  li.scrollIntoView({ block: 'nearest' });
  return li;
}

function speak(text) {
  if (!speaking || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === 'es' ? 'es-MX' : 'en-US';
  utterance.rate = 0.95;
  speechSynthesis.speak(utterance);
}

async function send(raw) {
  const text = redact(raw.trim());
  if (!text || busy) return;
  if (messages.length >= 29) { bubble(COPY[lang].full, 'error'); return; }
  busy = true;
  const current = session;
  $('send').disabled = true;
  $('intro').hidden = true;
  $('text').value = '';
  const mine = bubble(text, 'user');
  const waiting = bubble(COPY[lang].waiting, 'assistant waiting');

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [...messages, { role: 'user', text }], lang, state }),
    });
    if (!res.ok) throw Object.assign(new Error('request failed'), { status: res.status });
    const result = await res.json();
    if (current !== session) return; // the user started another case meanwhile
    messages.push({ role: 'user', text }, { role: 'assistant', text: result.reply });
    state = result.state;
    last = result;
    if (result.lang !== lang) { lang = result.lang; renderCopy(); }
    waiting.remove();
    bubble(result.reply, 'assistant');
    renderPanel(result);
    speak(result.reply);
  } catch (error) {
    if (current !== session) return;
    waiting.remove();
    mine.remove();
    $('text').value = text; // keep what they wrote so they can retry
    bubble(error.status === 429 ? COPY[lang].busy : COPY[lang].error, 'error');
  } finally {
    if (current === session) {
      busy = false;
      $('send').disabled = false;
      $('text').focus();
    }
  }
}

$('form').addEventListener('submit', (event) => { event.preventDefault(); send($('text').value); });
$('text').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); send($('text').value); }
});
$('lang').addEventListener('click', () => { lang = lang === 'es' ? 'en' : 'es'; renderCopy(); });
$('speak').addEventListener('click', () => {
  speaking = !speaking;
  $('speak').setAttribute('aria-pressed', String(speaking));
  if (!speaking) window.speechSynthesis?.cancel();
  else if (messages.length) speak(messages.at(-1).text);
});
$('restart').addEventListener('click', () => {
  session += 1;
  messages = []; state = {}; last = null; busy = false;
  window.speechSynthesis?.cancel();
  $('send').disabled = false;
  $('messages').replaceChildren();
  $('panel').hidden = true;
  $('jump').hidden = true;
  $('mode').hidden = true;
  layout.dataset.level = 'unknown';
  $('intro').hidden = false;
  $('text').value = '';
  $('text').focus();
});

$('speak').hidden = !('speechSynthesis' in window);
renderCopy();
