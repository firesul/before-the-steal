// Fixed-rule detector. It answers alone when the AI is unreachable or out of
// quota, and double-checks the most serious signs when the AI does answer. It is
// deliberately simple; the AI is the main detector because it understands context.

const P = {
  asks_code: [
    /(?:dame|d[aá]me|dar|diga|dile|digas|env[ií]\w*|mand\w+|comp[aá]rt\w+|pas[ae]\w*|dict\w+|pid\w+|piden|solicit\w+|necesit\w+)[^.!?\n]{0,40}\bc[oó]digo/i,
    /(?:m[aá]nd[ae]|p[aá]s[ae]|d[ií]ct[ae]|comp[aá]rt[ae]|d[ií]g[ae]|env[ií][ae])(?:me|nos)\b[^.!?\n]{0,40}\bc[oó]digo/i,
    /(?:give|tell|read|send|share|text|ask\w*|want\w*|need\w*)[^.!?\n]{0,40}\b(?:code|otp)\b/i,
  ],
  asks_credentials: [
    /\b(?:dame|dar|diga|env[ií]\w*|pid\w+|piden|solicit\w+|confirm\w+|necesit\w+)[^.!?\n]{0,50}\b(?:contrase[nñ]a|nip|cvv|n[uú]mero de (?:mi |tu |la )?tarjeta|datos de (?:mi |tu |la )?tarjeta)/i,
    /(?:m[aá]nd[ae]|p[aá]s[ae]|d[ií]ct[ae]|comp[aá]rt[ae]|d[ií]g[ae]|env[ií][ae])(?:me|nos)\b[^.!?\n]{0,50}\b(?:contrase[nñ]a|nip|cvv|n[uú]mero de (?:mi |tu |la )?tarjeta|datos de (?:mi |tu |la )?tarjeta)/i,
    /(?:give|tell|(?:send|share|text|read) (?:me|us|them)|ask\w*|want\w*|need\w*|confirm\w*)[^.!?\n]{0,50}\b(?:password|pin|cvv|card (?:number|details)|social security)/i,
  ],
  remote_access: [
    /anydesk|teamviewer|quick ?support|rustdesk/i,
    /(?:instal\w+|descarg\w+)[^.!?\n]{0,40}\b(?:app|aplicaci[oó]n|programa)/i,
    /compart\w+[^.!?\n]{0,20}\bpantalla/i,
    /(?:install|download)[^.!?\n]{0,40}\b(?:app|program|software)|share (?:my|your) screen|remote access/i,
  ],
  safe_account: [
    /cuenta (?:segura|de seguridad|protegida)/i,
    /(?:safe|secure|protected) account/i,
  ],
  untraceable_payment: [
    /tarjetas? de regalo|gift ?cards?|bitcoin|cripto|crypto|usdt|western union|wire transfer|zelle/i,
    /(?:dep[oó]sit\w+|pag\w+)[^.!?\n]{0,40}\boxxo/i,
  ],
  upfront_fee: [
    /\b(?:paquete|env[ií]o|pedido)\b[^!?\n]{0,60}\b(?:detenid|retenid|no pudo entregarse)[^!?\n]{0,50}\b(?:pag(?:ar|ue|o|a)|cubr[ae]|deposit(?:ar|e|a))\b/i,
    /\b(?:package|parcel|delivery|order)\b[^!?\n]{0,40}\b(?:on hold|held|stuck|could not be delivered|couldn[’']?t be delivered)\b[^!?\n]{0,50}\b(?:pay|fee)\b/i,
    /(?:pag\w+|dep[oó]sit\w+|transfier\w+)[^.!?\n]{0,60}\b(?:liberar|recibir|entregar|reclamar|comisi[oó]n|gastos|tr[aá]mite|env[ií]o|anticipo|aduana)/i,
    /(?:pay|send)[^.!?\n]{0,60}\b(?:release|receive|claim|fee|customs|processing|redeliver\w*)/i,
  ],
  family_emergency: [
    // A stranger who names a relative and wants money.
    /\b(?:alguien|un (?:se[nñ]or|hombre|tipo|desconocido)|una (?:se[nñ]ora|mujer)|me (?:dicen|llamaron|marcaron|hablaron))(?!\p{L})[^?\n]{0,60}\b(?:hij[oa]|niet[oa]|sobrin[oa]|herman[oa]|prim[oa]|espos[oa]|t[ií][oa]|abuel[oa]|mam[aá]|pap[aá])(?!\p{L})[^?\n]{0,60}(?:\b(?:dar(?:le|les)?|pag(?:ar|ue)|mand(?:ar|e)|deposit(?:ar|e)|dinero|rescate)\b|\$|\d+ ?(?:pesos|d[oó]lares|dlls|usd))/iu,
    /\b(?:someone|somebody|a (?:man|woman|guy|stranger)|they (?:say|said|called))\b[^?\n]{0,60}\b(?:grandson|granddaughter|son|daughter|nephew|niece|cousin|brother|sister|husband|wife|mom|mother|dad|father)\b[^?\n]{0,60}(?:\b(?:give|pay|send|wire|money|ransom)\b|\$|\d+ ?(?:usd|dollars))/iu,
    /(?:soy|dice que es|dijo ser|es)\s+(?:tu|mi|su)\s+(?:hij[oa]|niet[oa]|sobrin[oa]|prim[oa]|herman[oa]|t[ií][oa]|mam[aá]|pap[aá])/i,
    /(?:tenemos|tienen a|secuestr\w+|accidente|detenid[oa])[^.!?\n]{0,40}\b(?:hij[oa]|niet[oa]|familiar|sobrin[oa]|herman[oa]|prim[oa]|espos[oa]|t[ií][oa]|abuel[oa]|mam[aá]|pap[aá])(?![\p{L}])/iu,
    /\b(?:hij[oa]|niet[oa]|familiar|sobrin[oa]|herman[oa]|prim[oa]|espos[oa]|t[ií][oa]|abuel[oa]|mam[aá]|pap[aá])(?![\p{L}])[^.!?\n]{0,60}\b(?:accidente|detenid[oa]|secuestr\w+|n[uú]mero nuevo|cambi[oó] de n[uú]mero)/iu,
    /\b(?:grandson|granddaughter|son|daughter|nephew|niece|cousin|brother|sister|husband|wife|mom|mother|dad|father)\b[^.!?\n]{0,60}\b(?:accident|jail|arrested|bail|kidnapp\w+|new number)/i,
    /\bkidnapp\w+[^.!?\n]{0,40}\b(?:grandson|granddaughter|son|daughter|nephew|niece|cousin|brother|sister|husband|wife|mom|mother|dad|father)\b/i,
  ],
  secrecy: [
    /no (?:le )?(?:cuelgue\w*|digas?|cuentes?|comentes?|colgar)/i,
    /(?:don'?t|do not|not to|never) (?:hang up|tell (?:anyone|my|your|the)|mention)|keep (?:it|this) (?:a )?secret/i,
  ],
  suspicious_link: [
    /\b(?:pag\w+|abr\w+|entr[ae]\w*|clic)\b[^.!?\n]{0,30}\b(?:enlace|link|liga)\b/i,
    /\b(?:pay|open|click|tap)\b[^.!?\n]{0,30}\blink\b/i,
    /\b(?:enlace|link|liga|c[oó]digo qr|qr code)\b/i,
    /https?:\/\/|\b[\w-]+\.(?:com|net|info|top|xyz|online|site|click)\b/i,
  ],
  too_good: [
    /(?:gan[eé]|ganaste|ganado|premio|sorteo|rendimiento\w* garantizad\w+|duplic\w+ (?:tu|mi) dinero|ganar \$?\d+)/i,
    /(?:won|winner|prize|lottery|guaranteed returns?|double (?:my|your) money)/i,
  ],
  threat: [
    /secuestr\w*|kidnapp\w*|\b(?:lo|la|los|las|te|le) (?:van? a |vamos a )?(?:mat(?:ar|an|amos)|lastim(?:ar|an|amos))\b|hacer(?:le|les|te)? da[nñ]o|\b(?:will|going to|gonna) (?:kill|hurt)\b/i,
    /(?:arrest\w+|demanda\w*|c[aá]rcel|embarg\w+|bloque\w+|cancel\w+|suspend\w+|cortar\w*|orden de aprehensi[oó]n|publicar\w*)/i,
    /(?:arrest\w*|lawsuit|sue|jail|deport\w*|suspend\w*|blocked|locked|shut off|warrant)/i,
  ],
  urgency: [
    /(?:urgente|urge|inmediat\w+|ahora mismo|de inmediato|en \d+ (?:minutos|horas)|hoy mismo|[uú]ltima oportunidad)/i,
    /(?:urgent\w*|immediately|right now|within \d+ (?:minutes|hours)|act now|last chance)/i,
  ],
  impersonation: [
    /(?:(?:me )?(?:llam[oó]|llamaron|escribi[oó]|escribieron|lleg[oó]|hablaron)|dicen? (?:que )?(?:son|ser|es))[^.!?\n]{0,60}\b(?:banco|bbva|banamex|santander|banorte|hsbc|sat|imss|cfe|telmex|polic[ií]a|fiscal[ií]a|correos|dhl|fedex|estafeta|amazon|mercado ?libre|microsoft)/i,
    /(?:called|texted|emailed|call from|text from|message from|claim\w*|says? (?:he|she|they)[^.!?\n]{0,10})[^.!?\n]{0,60}\b(?:bank|irs|social security|police|usps|ups|fedex|dhl|amazon|microsoft|apple|chase|wells fargo|medicare)/i,
  ],
};

const EXPOSURE = {
  // Without the accent these are orders ("pague", "instale"), so ask for "ya", "yo", "le"...
  paid: [/(?<!\p{L})(?:pagué|transfer[ií]|deposité|(?:ya|yo|le|les) (?:(?:le|les|lo) )?(?:pague|deposite)|(?:le|les) (?:mand[eé]|envi[eé]|di) (?:el )?dinero|(?:le|les) (?:mand[eé]|envi[eé]|di) \$?\d+)(?!\p{L})/iu, /\bI (?:already )?(?:paid|(?:sent|gave) (?:them |him |her )?(?:the )?(?:money|\$|\d))/i],
  shared_code: [/(?<!\p{L})(?:di|dije|mandé|pasé|envié|(?:ya|yo|le|les) (?:mande|pase|envie)) (?:el|un|mi) c[oó]digo/iu, /\bI (?:already )?(?:gave|told|read|sent|shared)[^.!?\n]{0,20}\bcode/i],
  shared_credentials: [/\b(?:(?:le|les) )?(?:di|dije|puse|escrib[ií]|met[ií]) (?:mi|mis|la|los|el)[^.!?\n]{0,20}\b(?:contrase[nñ]a|nip|tarjeta|cvv)/i, /\bI (?:already )?(?:gave|entered|typed|shared)[^.!?\n]{0,25}\b(?:password|pin|card|cvv)/i],
  installed_app: [/(?<!\p{L})(?:instalé|descargué|(?:ya|yo) (?:la |lo )?(?:instale|descargue)(?!\p{L})|compartí (?:mi |la )?pantalla|(?:ya|yo|les?) comparti (?:mi |la )?pantalla)/iu, /\bI (?:already )?(?:installed|downloaded|shared my screen)/i],
  shared_personal: [/\b(?:(?:le|les) )?(?:di|mand[eé]|envi[eé])[^.!?\n]{0,20}\b(?:ine|curp|direcci[oó]n|credencial|pasaporte)/i, /\bI (?:already )?(?:gave|sent)[^.!?\n]{0,25}\b(?:id|license|passport|address|ssn)\b/i],
};

const VERIFIED = [
  /(?:yo|les?) (?:llam[eé]|marqu[eé])[^.!?\n]{0,60}\b(?:reverso|atr[aá]s de (?:mi|la) tarjeta|n[uú]mero oficial|app oficial)/i,
  /I called[^.!?\n]{0,60}\b(?:back of my card|official (?:number|app))/i,
];

// "Never share this code" is what honest messages say, not a request for it.
const WARNING = /\b(?:no|nunca|jam[aá]s|never|not|don[’']?t|won[’']?t)\s+(?:[\p{L}’']+\s+){0,3}?(?:compart\w*|d[eé]s?|dig\w+|env[ií]\w+|m[aá]nd\w+|p[aá]s[ae]\w*|d[ií]ct\w+|ped\w+|pid\w+|solicit\w+|share|give|tell|send|read|ask)(?![\p{L}])[^.!?\n]{0,60}/giu;

// The quote is widened to whole words ("dame el código" inside "mándame el
// código"), because the agent drops quotes that cut a word in half.
const firstMatch = (patterns, text) => {
  for (const pattern of patterns) {
    const m = text.match(pattern);
    if (!m) continue;
    const before = text.slice(0, m.index).match(/[\p{L}\p{N}]*$/u)[0];
    const after = text.slice(m.index + m[0].length).match(/^[\p{L}\p{N}]*/u)[0];
    return (before + m[0] + after).trim();
  }
  return null;
};

/** @param {string[]} userTexts messages written by the user, oldest first */
export function detectOffline(userTexts) {
  // No real word is this long. Cutting them keeps a hostile message such as
  // "pagpagpag..." from making the patterns below run for many seconds.
  const text = userTexts.join('\n').replace(/[\p{L}\p{N}_]{41,}/gu, (word) => word.slice(0, 40));
  const requests = text.replace(WARNING, ' ');
  const signals = [];
  for (const [id, patterns] of Object.entries(P)) {
    const evidence = firstMatch(patterns, id === 'asks_code' || id === 'asks_credentials' ? requests : text);
    if (evidence) signals.push({ id, evidence });
  }
  const exposure = Object.keys(EXPOSURE).filter((id) => firstMatch(EXPOSURE[id], text));
  return {
    signals,
    exposure,
    verifiedIndependently: VERIFIED.some((p) => p.test(text)),
    enoughInfo: false,
  };
}
