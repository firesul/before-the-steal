// The agent. It knows nothing about web pages or phone calls: it takes a
// conversation and returns what to say, so the chat and the future phone line
// share exactly the same behaviour.

import { redact } from '../public/shared/redact.js';
import { SIGNALS, EXPOSURE_IDS } from './signals.js';
import { assessRisk } from './risk.js';
import { detectOffline } from './rules.js';
import { analyse } from './ai.js';
import { VERDICT, TEXT, buildSteps } from './advice.js';
import { findMoment, MOMENT_TEXT, COMPLETE } from './moments.js';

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
function userLanguage(text, claimed, current) {
  const es = (text.match(SPANISH_HINT) ?? []).length;
  const en = (text.match(ENGLISH_HINT) ?? []).length;
  // "No" or "ok" says nothing about the language: stay in the one in use.
  if (current && es + en < 2) return current;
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

/** True when the sentence says almost the same as something already said. */
function repeats(sentence, earlier) {
  const words = new Set(normalise(sentence).split(' '));
  return earlier.some((text) => text.split(/(?<=[.?!])\s+/).some((old) => {
    const known = new Set(normalise(old).split(' '));
    const shared = [...words].filter((w) => known.has(w)).length;
    return shared / Math.max(words.size, 1) >= 0.6;
  }));
}

/**
 * @param {{role: 'user'|'assistant', text: string}[]} messages
 * @param {{lang?: 'es'|'en', state?: {level?: string, exposure?: string[], signals?: {id: string, evidence: string}[]}, analyseImpl?: typeof analyse}} [options]
 */
export async function respond(messages, { lang = 'es', state = {}, analyseImpl = analyse } = {}) {
  const transcript = messages.map((m) => ({ role: m.role, text: redact(m.text) }));
  const userTexts = transcript.filter((m) => m.role === 'user').map((m) => m.text);

  const latest = userTexts.at(-1) ?? '';

  let mode = 'ai';
  let reading;
  try {
    const raw = await analyseImpl(transcript);
    const claimed = raw.language === 'en' ? 'en' : 'es';
    const language = userLanguage(latest, claimed, userTexts.length > 1 ? lang : null);
    const wording = (text) => (language === claimed ? inLanguage(cleanAnswer(text), language) : '');
    reading = {
      lang: language,
      onTopic: raw.on_topic !== false,
      moment: raw.moment,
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
      lang: guessLanguage(latest, lang),
      onTopic: true, exposureKnown: false, answer: '', question: '',
    };
  }

  // The AI can miss an obvious sign, or forget one it found earlier. Risk must
  // not drop because of that: earlier signs stay, and fixed rules double-check
  // the critical signs, relatives in trouble and what the person already gave away.
  const rules = detectOffline(userTexts);
  const critical = rules.signals.filter(({ id }) => SIGNALS[id].critical || id === 'family_emergency');
  reading.signals = keepSupported([...reading.signals, ...critical, ...(state.signals ?? [])], userTexts);

  const t = TEXT[reading.lang];
  const said = messages.filter((m) => m.role === 'assistant').map((m) => m.text);
  const openQuestion = !state.exposureKnown && said.some((text) => text.includes(t.askExposure));
  const moment = findMoment(latest, {
    asked: said.at(-1)?.includes(t.askDetail) ? 'detail' : openQuestion ? 'exposure' : '',
    fromAi: reading.moment,
    hasRelative: reading.signals.some(({ id }) => id === 'family_emergency'),
  });
  // What they already gave away stays known, unless they now say it was nothing.
  const given = new Set([...reading.exposure, ...rules.exposure, ...(moment === 'gave_nothing' ? [] : state.exposure ?? [])]);
  reading.exposure = EXPOSURE_IDS.filter((id) => given.has(id));

  // Nobody asked for money, codes, apps or links: enough to say it looks calm.
  if (moment === 'asked_nothing') reading.enoughInfo = true;

  const { score, level } = assessRisk(reading.signals, reading);
  const relativeOk = Boolean(state.relativeOk) || (said.length > 0 && moment === 'relative_ok');
  const exposureKnown = Boolean(state.exposureKnown) || reading.exposureKnown || reading.exposure.length > 0 || moment === 'gave_nothing';
  const steps = buildSteps({ ...reading, level, relativeOk });

  const reply = compose({
    latest, reading, level, steps, moment, said, t, relativeOk, exposureKnown,
    levelChanged: level !== 'unknown' && level !== state.level,
    newExposure: reading.exposure.some((id) => !(state.exposure ?? []).includes(id)),
  });

  return {
    reply,
    lang: reading.lang,
    level,
    score,
    signals: reading.signals.map((s) => ({ ...s, label: SIGNALS[s.id][reading.lang] })),
    steps,
    exposure: reading.exposure,
    mode,
    state: { level, exposure: reading.exposure, signals: reading.signals.map(({ id, evidence }) => ({ id, evidence })), relativeOk, exposureKnown },
  };
}

/** Puts the reply together: react to the latest message, then the next useful thing. */
function compose({ latest, reading, level, steps, moment, said, t, relativeOk, exposureKnown, levelChanged, newExposure }) {
  const { lang } = reading;
  const heard = (text) => said.some((old) => old.includes(text));
  const join = (...parts) => parts.filter(Boolean).join(' ');
  const reaction = MOMENT_TEXT[lang][moment];
  const answer = reading.answer && !repeats(reading.answer, said) ? reading.answer : '';
  const verdict = levelChanged ? VERDICT[lang][level] : '';

  // Something was just lost: nothing matters more than the first emergency steps.
  if (newExposure) return join(answer, verdict, ...steps.slice(0, said.length ? 2 : 1));

  if (level === 'unknown') {
    if (moment === 'thanks') return MOMENT_TEXT[lang].thanks_calm;
    if (moment === 'asked_unclear') return reaction;
    if (!reading.onTopic && moment === 'other') return t.offTopic;
    // Someone who already told a story gets the precise question, not "who was it?".
    const story = said.length === 0 && latest.split(/\s+/).length > 4;
    const question = [reading.question, story ? '' : t.askMore, t.askDetail, t.askPaste].find((q) => q && !heard(q)) ?? t.askPaste;
    return join(['lost', 'greeting'].includes(moment) ? reaction : answer, question, heard(t.meanwhile) ? '' : t.meanwhile);
  }

  // The first message about a case always gets the verdict and the first step.
  const followUp = said.length > 0 && !(levelChanged && moment === 'other' && level !== 'low');
  if (!followUp) return join(answer, verdict, steps[0], pickQuestion({ reading, level, t, relativeOk, exposureKnown, heard }));
  if (!reading.onTopic && moment === 'other') return t.offTopic;

  if (moment === 'thanks' && level === 'low') return MOMENT_TEXT[lang].thanks_calm;
  if (level === 'low') return join(verdict, reaction ?? answer, heard(steps[0]) || COMPLETE.has(moment) ? '' : steps[0]) || t.allSaid;

  if (moment === 'report' && reading.exposure.length) return join(steps[0], MOMENT_TEXT[lang].report_lost);
  if (COMPLETE.has(moment)) {
    const question = ['relative_ok', 'insisting'].includes(moment) && !exposureKnown ? t.askExposure : '';
    return join(heard(reaction) ? t.allSaid : reaction, question);
  }
  const next = steps.filter((step) => !heard(step));
  const advice = moment === 'lost' ? (next.length ? next : steps).slice(0, 2) : [next[0]];
  const question = pickQuestion({ reading, level, t, relativeOk, exposureKnown, heard });
  return join(reaction ?? answer, ...advice, said.at(-1).includes(question || '\n') ? '' : question) || t.allSaid;
}

function pickQuestion({ reading, level, t, relativeOk, exposureKnown, heard }) {
  if (level === 'low') return '';
  const has = (id) => reading.signals.some((s) => s.id === id);
  // Once someone is being scammed, what matters is what they already handed over.
  if (!exposureKnown) return t.askExposure;
  if (has('family_emergency') && !relativeOk) return heard(t.askRelative) ? '' : t.askRelative;
  if (level === 'high') return '';
  if (has('impersonation') && !reading.verifiedIndependently && !heard(t.askVerify)) return t.askVerify;
  return reading.question && !heard(reading.question) ? reading.question : '';
}
