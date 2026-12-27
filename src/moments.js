// What the person's latest message means for the conversation. Short replies such
// as "nothing", "he's fine" or "I'm scared" need their own answer, not the same
// summary again. Fixed text, like every other piece of advice.

export const MOMENTS = {
  lost: 'they are scared, confused or ask what to do',
  relative_ok: 'they say they reached the relative and the relative is fine',
  relative_missing: 'they cannot reach the relative, or say the relative is not fine',
  gave_nothing: 'they say they have not given money, data, codes or access',
  gave_unclear: 'they say they did give something, without saying what',
  about_to_act: 'they plan to pay, send money or share something, or ask if they should',
  doubts: 'they think it might be real, or the caller knew personal details',
  insisting: 'the other party keeps calling, writing or threatening',
  report: 'they ask who to call or whether to report it',
  thanks: 'they say thanks, ok or goodbye',
  greeting: 'only a greeting',
  other: 'anything else, including new facts about what happened',
};

const NOT_YET = /^\W*(?:no+\W+)?(?:no+|nada(?: de eso)?|ninguno|ninguna|nothing|none(?: of (?:that|those))?|nope|not yet|todav[ií]a no|a[uú]n no|para nada)\W*$/iu;
const YES = /^\W*(?:s[ií]|yes|yeah|yep|ya|creo que s[ií]|i think so)\W*$/iu;

// "He's not okay", "is he ok?" and "no sé si está bien" are not good news.
const NOT_FINE = /\?|\bnot\b|n['’]t\b|\bno (?:est[aá]|s[eé]|contesta|responde)(?!\p{L})/iu;

// Checked in order. The fixed rules win over the AI because they are predictable.
const PATTERNS = [
  ['relative_missing', /\bno (?:me |nos )?(?:contesta|responde)|\bno (?:lo|la) (?:encuentro|localizo|encontramos)|\bno est[aá] bien|\bnot (?:ok|okay|fine|answering|responding|picking up)\b|\b(?:doesn|won|isn)['’]?t (?:answer|answering|pick)|can['’]?t (?:reach|find|contact)/iu],
  ['relative_ok', /(?:ya )?(?:habl[eé]|le (?:marqu[eé]|llam[eé])|contest[oó]|dice|dijo)[^.!?\n]{0,40}\best[aá] bien(?!\p{L})|^\W*(?:(?:él|ella|mi \p{L}+|s[ií],?) )?(?:ya )?est[aá] bien\W*$|no le pas[oó] nada|(?<!not )\b(?:he|she|him|her|they|it)(?:['’]?s| is| are| was)?(?: \p{L}+){0,3} (?:ok|okay|fine|safe|alright|all right)\W*$/iu],
  ['gave_nothing', /\bno (?:les? |les? he )?(?:di|dije|dado|mand[eé]|mandado|pagu[eé]|pagado|envi[eé]|enviado|compart[ií])\b|\b(?:did ?n['’]?o?t|have ?n['’]?o?t|never) (?:give|gave|given|send|sent|pay|paid|tell|told|share|shared)\b/iu],
  ['insisting', /(?:sig(?:ue|uen)|no dejan? de|otra vez|a cada rato)[^.!?\n]{0,25}(?:llam|marc|escrib|mand|insist|amenaz)|\b(?:keep|keeps|won['’]?t stop|still)\b[^.!?\n]{0,15}(?:call|text|writ|messag|threat)/iu],
  ['about_to_act', /\bvoy a (?:pagar|mandar|depositar|transferir|envi|dar|pas)|¿?(?:le|les|lo) (?:pago|mando|deposito|transfiero|env[ií]o)\W*$|¿?(?:debo|deber[ií]a|puedo) (?:pagar|mandar|depositar|transferir|enviar|dar)|\bshould i (?:pay|send|give|tell|share|click|open)|\bi(?:['’]?m| am) (?:going to|gonna|about to) (?:pay|send|give|transfer)|\bi(?:['’]ll| will) (?:pay|send|give)/iu],
  ['doubts', /suenan? (?:muy )?(?:real|verdad|convincente)|parecen? (?:de verdad|real)|y si (?:s[ií] )?es (?:verdad|real|cierto|[eé]l|ella)|sab(?:e|en|[ií]an?) (?:mi|mis|c[oó]mo me llamo|d[oó]nde)|what if (?:it|he|she|they)|sound(?:s|ed) (?:so |very |really )?(?:real|like (?:him|her))|kn[eo]ws? (?:my|where)/iu],
  ['report', /(?:a qui[eé]n|d[oó]nde|debo|deber[ií]a|puedo)[^.!?\n]{0,25}(?:llam|denunci|report|polic[ií]a)|(?:who|where|should|can|do)\b[^.!?\n]{0,20}\b(?:call|report|police)/iu],
  ['lost', /no s[eé] qu[eé] (?:hacer|hago|pensar)|^\W*(?:y (?:ahora )?)?(?:entonces )?qu[eé] (?:hago|puedo hacer|debo hacer)|tengo (?:mucho )?miedo|estoy (?:muy )?(?:asustad|nervios|preocupad|confundid)|ay[uú]d[ae](?:me)?\W*$|do ?n['’]?o?t know what to do|what (?:do|should|can) i do|\bi(?:['’]?m| am) (?:so |really |very )?(?:scared|afraid|worried|nervous|confused|lost)|help me\W*$/iu],
  ['thanks', /^\W*(?:(?:ok|okay|va|vale|listo|perfecto|entendido|bueno)\W*)?(?:muchas |mil )?(?:gracias|thank you|thanks)(?!\p{L})[^?]{0,30}$|^\W*(?:ok|okay|va|vale|listo|entendido|perfecto|got it|bye|adi[oó]s)\W*$/iu],
  ['greeting', /^\W*(?:hola|buen[oa]s(?: d[ií]as| tardes| noches)?|hello|hi|hey)\W*$/iu],
];

/** Works out the moment from the latest message and what was asked just before it. */
export function findMoment(text, { asked = '', fromAi = 'other', hasRelative = false } = {}) {
  if (asked === 'exposure') {
    if (NOT_YET.test(text)) return 'gave_nothing';
    if (YES.test(text)) return 'gave_unclear';
  }
  if (asked === 'detail') {
    if (NOT_YET.test(text)) return 'asked_nothing';
    if (YES.test(text)) return 'asked_unclear';
  }
  const fine = hasRelative && !NOT_FINE.test(text);
  const found = PATTERNS.find(([id, pattern]) => pattern.test(text) && (id === 'relative_ok' ? fine : id !== 'relative_missing' || hasRelative))?.[0];
  if (found) return found;
  if (!Object.hasOwn(MOMENTS, fromAi) || (fromAi === 'relative_ok' && !fine) || (fromAi === 'relative_missing' && !hasRelative)) return 'other';
  return fromAi;
}

// Said first, then the reply goes on with the next useful step or question.
export const MOMENT_TEXT = {
  es: {
    lost: 'Respira, vamos paso a paso.',
    relative_ok: 'Qué alivio que esté bien. Eso apunta a que la llamada era un engaño: no mandes dinero y no les contestes más.',
    relative_missing: 'Sé que angustia, pero que no conteste no prueba que la amenaza sea cierta: a veces les piden apagar el teléfono. Pregunta ahora a quien viva o trabaje con esa persona, no mandes dinero y, si nadie logra localizarla, llama al 911.',
    gave_nothing: 'Muy bien, eso te protege. No les contestes más y bloquea ese número.',
    gave_unclear: 'Gracias por decírmelo, todavía puedes actuar. ¿Qué les diste: dinero, un código, una contraseña o acceso a tu teléfono?',
    about_to_act: 'Espera, no lo hagas todavía.',
    doubts: 'Es normal dudar: los estafadores suenan reales y a veces ya saben tus datos. Comprobarlo por tu cuenta no te quita nada.',
    insisting: 'No contestes aunque insistan o amenacen: cada respuesta les da otra oportunidad. Guarda los mensajes como prueba.',
    report: 'Sí, puedes reportarlo aunque no hayas perdido dinero. Guarda el número y los mensajes. En “A quién acudir” están los teléfonos.',
    report_lost: 'También puedes reportarlo: en “A quién acudir” están los teléfonos.',
    thanks: 'Aquí estoy si me necesitas. Si vuelven a buscarte, no hagas nada y cuéntame primero.',
    thanks_calm: 'Aquí estoy si me necesitas. Si algo te parece raro, cuéntame antes de pagar o dar datos.',
    asked_unclear: '¿Cuál de esas cosas te pidieron? Cuéntame con tus palabras.',
    greeting: 'Hola, estoy aquí para ayudarte.',
  },
  en: {
    lost: "Take a breath, let's go step by step.",
    relative_ok: "What a relief that they're fine. That points to the call being a scam: don't send money and don't answer them again.",
    relative_missing: "I know this is distressing, but no answer does not prove the threat is true: callers sometimes trick people into turning off their phone. Ask someone who lives or works with them now, don't send money and, if nobody can reach them, call 911.",
    gave_nothing: "Good, that protects you. Don't answer them again and block that number.",
    gave_unclear: 'Thank you for telling me, you can still act. What did you give them: money, a code, a password or access to your phone?',
    about_to_act: "Wait, don't do it yet.",
    doubts: "It's normal to doubt: scammers sound real and sometimes already know your details. Checking for yourself costs you nothing.",
    insisting: "Don't answer even if they insist or threaten you: every reply gives them another chance. Keep the messages as proof.",
    report: "Yes, you can report it even if you lost no money. Keep the number and the messages. The contacts are under “Who can help”.",
    report_lost: 'You can also report it: the contacts are under “Who can help”.',
    thanks: "I'm here if you need me. If they contact you again, don't do anything and tell me first.",
    thanks_calm: "I'm here if you need me. If anything looks odd, tell me before you pay or share anything.",
    asked_unclear: 'Which of those did they ask for? Tell me in your own words.',
    greeting: "Hello, I'm here to help.",
  },
};

// These already say what to do, so no extra step follows them.
export const COMPLETE = new Set(['relative_ok', 'relative_missing', 'gave_nothing', 'gave_unclear', 'insisting', 'report', 'thanks']);
