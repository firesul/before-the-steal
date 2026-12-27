// The agent. It knows nothing about web pages or phone calls: it takes a
// conversation and returns what to say, so the chat and the future phone line
// share exactly the same behaviour.

import { redact } from '../public/shared/redact.js';
import { SIGNALS, EXPOSURE_IDS } from './signals.js';
import { assessRisk } from './risk.js';
import { detectOffline } from './rules.js';
import { analyse } from './ai.js';
import { VERDICT, TEXT, buildSteps } from './advice.js';

const normalise = (s) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Keep only signs whose quote really appears in what the user wrote. */
export function keepSupported(signals, userTexts) {
  const haystack = ` ${normalise(userTexts.join(' \n '))} `;
  const seen = new Set();
  return signals.filter(({ id, evidence }) => {
    const quote = normalise(evidence ?? '');
    if (!Object.hasOwn(SIGNALS, id) || seen.has(id) || !quote || !haystack.includes(` ${quote} `)) return false;
    seen.add(id);
    return true;
  });
}

// The model is told not to do these things; this makes sure of it.
const FORBIDDEN = [
  /https?:|www\.|\b[\w-]+\.(?:com|mx|org|net|gov)\b/i,
  /\d{3}[\d\s().-]{4,}/,
  /(?<!no )\b(?:es|parece|suena) (?:seguro|leg[ií]timo|confiable|real)\b/i,
  /(?<!not )\b(?:is|it's|looks|seems|sounds) (?:safe|legit(?:imate)?|genuine|trustworthy)\b/i,
  /\bpuedes confiar\b|\byou can trust\b/i,
  /\b(?:es|está|son|están) (?:oficial(?:es)?|verificad[oa]s?)\b|\b(?:is|are) (?:official|verified)\b/i,
];
export const cleanAnswer = (text) => {
  const answer = String(text ?? '').trim();
  return FORBIDDEN.some((p) => p.test(answer)) ? '' : answer;
};

const SPANISH_HINT = /[¿¡ñáéíóú]|\b(?:el|la|los|las|le|lo|que|me|mi|tu|su|una?|de|del|en|es|y|ya|con|por|para|banco|llam\w+|dinero|hola)\b/gi;
const ENGLISH_HINT = /\b(?:the|they|he|she|him|his|her|i|it|you|your|my|an|this|that|to|is|was|have|already|gave|got|for|from|with|of|called|bank|money|hello|hi|and)\b/gi;
function guessLanguage(text, preferred) {
  const es = (text.match(SPANISH_HINT) ?? []).length;
  const en = (text.match(ENGLISH_HINT) ?? []).length;
  return es === en ? preferred : es > en ? 'es' : 'en';
}

/** The model sometimes gets the language wrong. Overrule it only when the text is clear. */
function userLanguage(text, claimed) {
  const es = (text.match(SPANISH_HINT) ?? []).length;
  const en = (text.match(ENGLISH_HINT) ?? []).length;
  if (claimed === 'es' && en >= 3 && es <= 1) return 'en';
  if (claimed === 'en' && es >= 3 && en <= 1) return 'es';
  return claimed;
}

/** The model sometimes answers in the other language: drop that sentence. */
export function inLanguage(text, lang) {
  const es = (text.match(SPANISH_HINT) ?? []).length;
  const en = (text.match(ENGLISH_HINT) ?? []).length;
  const [own, other] = lang === 'es' ? [es, en] : [en, es];
  return other >= own + 2 ? '' : text;
}

/**
 * @param {{role: 'user'|'assistant', text: string}[]} messages
 * @param {{lang?: 'es'|'en', state?: {level?: string, exposure?: string[], signals?: {id: string, evidence: string}[]}, analyseImpl?: typeof analyse}} [options]
 */
export async function respond(messages, { lang = 'es', state = {}, analyseImpl = analyse } = {}) {
  const transcript = messages.map((m) => ({ role: m.role, text: redact(m.text) }));
  const userTexts = transcript.filter((m) => m.role === 'user').map((m) => m.text);

  let mode = 'ai';
  let reading;
  try {
    const raw = await analyseImpl(transcript);
    const claimed = raw.language === 'en' ? 'en' : 'es';
    const language = userLanguage(userTexts.at(-1) ?? '', claimed);
    const wording = (text) => (language === claimed ? inLanguage(cleanAnswer(text), language) : '');
    reading = {
      lang: language,
      onTopic: raw.on_topic !== false,
      signals: keepSupported(raw.signals ?? [], userTexts),
      exposure: EXPOSURE_IDS.filter((id) => (raw.exposure ?? []).includes(id)),
      exposureKnown: Boolean(raw.exposure_known),
      verifiedIndependently: Boolean(raw.verified_independently),
      enoughInfo: Boolean(raw.enough_info),
      answer: wording(raw.answer),
      question: wording(raw.question),
    };
  } catch (error) {
    console.error('[agent] AI unavailable, using offline rules:', error.message);
    mode = 'offline';
    reading = {
      ...detectOffline(userTexts),
      lang: guessLanguage(userTexts.at(-1) ?? '', lang),
      onTopic: true, exposureKnown: false, answer: '', question: '',
    };
  }

  // The AI can miss an obvious sign, or forget one it found earlier. Risk must
  // not drop because of that: earlier signs stay, and fixed rules double-check
  // the critical signs and what the person already gave away.
  const rules = detectOffline(userTexts);
  const critical = rules.signals.filter(({ id }) => SIGNALS[id].critical);
  reading.signals = keepSupported([...reading.signals, ...critical, ...(state.signals ?? [])], userTexts);
  const given = new Set([...reading.exposure, ...rules.exposure]);
  reading.exposure = EXPOSURE_IDS.filter((id) => given.has(id));

  const { score, level } = assessRisk(reading.signals, reading);
  const t = TEXT[reading.lang];
  const steps = buildSteps({ ...reading, level });

  const levelChanged = level !== 'unknown' && level !== state.level;
  const newExposure = reading.exposure.some((id) => !(state.exposure ?? []).includes(id));

  const parts = [];
  if (!reading.onTopic) {
    parts.push(t.offTopic);
  } else {
    if (reading.answer) parts.push(reading.answer);
    if (levelChanged) parts.push(VERDICT[reading.lang][level]);
    // Speak the most important step when something changed, or when there is
    // nothing else to say.
    if (steps.length && (levelChanged || newExposure || !reading.answer)) parts.push(steps[0]);
    parts.push(nextQuestion({ reading, level, t }));
  }

  return {
    reply: parts.filter(Boolean).join(' '),
    lang: reading.lang,
    level,
    score,
    signals: reading.signals.map((s) => ({ ...s, label: SIGNALS[s.id][reading.lang] })),
    steps,
    exposure: reading.exposure,
    mode,
    state: { level, exposure: reading.exposure, signals: reading.signals.map(({ id, evidence }) => ({ id, evidence })) },
  };
}

function nextQuestion({ reading, level, t }) {
  // Once someone is being scammed, the only thing worth asking is what they
  // have already handed over.
  if (level === 'high') return reading.exposureKnown || reading.exposure.length ? '' : t.askExposure;
  if (reading.question) return reading.question;
  if (level === 'unknown') return t.askMore;
  if (level === 'caution' && !reading.verifiedIndependently) return t.askVerify;
  return '';
}
