// Every instruction the user can receive about safety is written here by hand.
// The AI never invents steps, phone numbers or links.

export const VERDICT = {
  es: {
    high: 'Esto tiene señales fuertes de fraude.',
    caution: 'Hay señales de alerta. No hagas nada todavía.',
    low: 'Con lo que me cuentas no veo señales claras de fraude, pero eso no garantiza que sea seguro.',
  },
  en: {
    high: 'This has strong signs of a scam.',
    caution: "There are warning signs. Don't do anything yet.",
    low: "From what you've told me I don't see clear signs of a scam, but that doesn't guarantee it's safe.",
  },
};

// Emergency steps, most urgent exposure first.
const EXPOSURE_STEPS = [
  ['installed_app', {
    es: ['Desconecta ese aparato de internet: apaga el wifi y los datos.', 'Desde otro teléfono, llama a tu banco al número que viene en tu tarjeta.', 'No abras tu banco en ese aparato hasta que alguien de confianza lo revise.'],
    en: ['Take that device offline: turn off wifi and mobile data.', 'From another phone, call your bank using the number on your card.', "Don't open your banking app on that device until someone you trust has checked it."],
  }],
  ['paid', {
    es: ['Llama ahora a tu banco al número que viene en tu tarjeta y pide detener o disputar el pago.', 'Guarda el comprobante, los mensajes y el número que te contactó.'],
    en: ['Call your bank now using the number on your card and ask them to stop or dispute the payment.', 'Keep the receipt, the messages and the number that contacted you.'],
  }],
  ['shared_code', {
    es: ['Llama ahora a tu banco al número que viene en tu tarjeta y pide bloquear la cuenta.', 'Cierra las sesiones abiertas y cambia la contraseña de la cuenta que mandó el código.'],
    en: ['Call your bank now using the number on your card and ask them to lock the account.', 'Sign out of all sessions and change the password of the account that sent the code.'],
  }],
  ['shared_credentials', {
    es: ['Llama ahora a tu banco al número que viene en tu tarjeta y pide bloquearla.', 'Cambia esa contraseña en todos los sitios donde la uses.'],
    en: ['Call your bank now using the number on your card and ask them to block it.', 'Change that password everywhere you use it.'],
  }],
  ['shared_personal', {
    es: ['Revisa tus cuentas estos días y activa las alertas de movimientos.', 'Desconfía de nuevas llamadas que ya conozcan tus datos.'],
    en: ['Watch your accounts over the next days and turn on transaction alerts.', 'Be wary of new calls from people who already know your details.'],
  }],
];

const SIGNAL_STEPS = {
  asks_code: { es: 'No compartas ningún código, ni siquiera con tu banco.', en: "Don't share any code, not even with your bank." },
  asks_credentials: { es: 'No des contraseñas, NIP ni datos de tu tarjeta.', en: "Don't give out passwords, PINs or card details." },
  remote_access: { es: 'No instales nada ni compartas tu pantalla.', en: "Don't install anything or share your screen." },
  safe_account: { es: 'No muevas tu dinero. Tu banco nunca te pide pasarlo a otra cuenta para protegerlo.', en: "Don't move your money. Your bank never asks you to transfer it to protect it." },
  family_emergency: { es: 'Llama a tu familiar al número que ya tenías guardado.', en: 'Call your relative on the number you already had saved.' },
  family_backup: { es: 'Si no contesta, pregunta a otro familiar o a sus amigos. No mandes dinero mientras tanto.', en: "If they don't answer, ask another relative or their friends. Don't send money in the meantime." },
  family_missing: { es: 'Si nadie logra localizarlo o hay amenazas, llama al 911.', en: 'If nobody can reach them or there are threats, call 911.' },
  untraceable_payment: { es: 'No envíes dinero.', en: "Don't send any money." },
  upfront_fee: { es: 'No pagues nada por adelantado.', en: "Don't pay anything up front." },
  suspicious_link: { es: 'No abras el enlace. Entra tú a la app o página oficial.', en: "Don't open the link. Go to the official app or site yourself." },
};

const GENERAL_STEPS = {
  high: {
    es: ['Cuelga o deja de responder.', 'Verifica por tu cuenta con un número oficial, no con el que te dieron.', 'Bloquea el número y cuéntaselo a alguien de confianza.'],
    en: ['Hang up or stop replying.', 'Check for yourself using an official number, not the one they gave you.', 'Block the number and tell someone you trust.'],
  },
  caution: {
    es: ['Haz una pausa: nadie serio te obliga a decidir en minutos.', 'Verifica por tu cuenta con un número oficial, no con el que te dieron.'],
    en: ['Pause: nobody legitimate forces you to decide in minutes.', 'Check for yourself using an official number, not the one they gave you.'],
  },
  low: {
    es: ['Si te piden dinero, códigos o contraseñas, detente y vuelve a preguntarme.'],
    en: ['If they ask for money, codes or passwords, stop and ask me again.'],
  },
  unknown: { es: [], en: [] },
};

/** Ordered checklist shown on screen. The first item is also spoken in the reply. */
export function buildSteps({ level, signals, exposure, lang, relativeOk = false }) {
  const has = (id) => signals.some((s) => s.id === id);
  const family = has('family_emergency');
  const active = (id) => (id.startsWith('family_') ? family && !relativeOk : has(id));
  const steps = [];
  for (const [id, text] of EXPOSURE_STEPS) if (exposure.includes(id)) steps.push(...text[lang]);
  if (level === 'high' || level === 'caution') {
    for (const id of Object.keys(SIGNAL_STEPS)) {
      if (active(id)) steps.push(SIGNAL_STEPS[id][lang]);
    }
  }
  // "Use an official number" only helps when they pose as an institution.
  const official = GENERAL_STEPS.high[lang][1];
  steps.push(...GENERAL_STEPS[level][lang].filter((step) => step !== official || !family || has('impersonation')));
  return [...new Set(steps)].slice(0, 6);
}

export const TEXT = {
  es: {
    offTopic: 'Solo puedo ayudarte con llamadas, mensajes u ofertas sospechosas.',
    askMore: '¿Quién te contactó y qué te pidió que hicieras?',
    askExposure: '¿Ya les diste algún dato, un código o dinero?',
    askVerify: '¿Ellos te buscaron a ti, o tú los llamaste a un número oficial?',
    askRelative: '¿Ya pudiste hablar con tu familiar?',
    askDetail: '¿Te pidieron dinero, un código, instalar algo o abrir un enlace?',
    askPaste: 'Escribe aquí el mensaje tal como llegó, o lo que te dijeron, y lo revisamos juntos.',
    meanwhile: 'Mientras tanto, no pagues ni compartas códigos.',
    allSaid: 'Ya tienes los pasos principales. Si pasa algo nuevo, cuéntame qué te dijeron.',
  },
  en: {
    offTopic: 'I can only help with suspicious calls, messages or offers.',
    askMore: 'Who contacted you, and what did they ask you to do?',
    askExposure: 'Have you already given them any information, a code or money?',
    askVerify: 'Did they contact you, or did you call them on an official number?',
    askRelative: 'Have you been able to talk to your relative?',
    askDetail: 'Did they ask for money, a code, to install something or to open a link?',
    askPaste: 'Type the message here just as it arrived, or what they said, and we can check it together.',
    meanwhile: "In the meantime, don't pay or share any codes.",
    allSaid: 'You already have the main steps. If anything new happens, tell me what they said.',
  },
};
