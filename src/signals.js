// Catalog of warning signs. The AI only says WHICH signs are present;
// the weights here decide how serious they are, so the score can be explained.
//
// critical: a legitimate bank, company or agency never asks for this.

export const SIGNALS = {
  asks_code: {
    weight: 0.85, critical: true,
    prompt: 'The other party asks the user to read out, send or type a verification code / OTP / token. NOT when a message merely delivers a code and says not to share it.',
    es: 'Te piden un código de verificación',
    en: 'They ask for a verification code',
  },
  asks_credentials: {
    weight: 0.85, critical: true,
    prompt: 'The other party asks for a password, PIN/NIP, CVV or full card number.',
    es: 'Te piden contraseña, NIP o datos de tu tarjeta',
    en: 'They ask for a password, PIN or card details',
  },
  remote_access: {
    weight: 0.85, critical: true,
    prompt: 'The other party asks the user to install an app, share their screen or give remote control of a device.',
    es: 'Quieren que instales algo o compartas tu pantalla',
    en: 'They want you to install something or share your screen',
  },
  safe_account: {
    weight: 0.9, critical: true,
    prompt: 'The other party tells the user to move their money to a "safe", "secure" or new account to protect it.',
    es: 'Te piden mover tu dinero a una cuenta "segura"',
    en: 'They tell you to move money to a "safe" account',
  },
  untraceable_payment: {
    weight: 0.6,
    prompt: 'Payment is demanded by gift card, cryptocurrency, wire transfer, cash deposit at a convenience store (OXXO) or to a stranger\'s personal account.',
    es: 'Piden un pago difícil de recuperar',
    en: 'They want a payment that is hard to recover',
  },
  upfront_fee: {
    weight: 0.6,
    prompt: 'The user must pay first to receive something: a prize, package, loan, job, refund or legal release.',
    es: 'Debes pagar antes de recibir algo',
    en: 'You must pay before receiving something',
  },
  family_emergency: {
    weight: 0.55,
    prompt: 'Someone claims to be a relative or friend (often from a new number), or to hold/represent one, and needs money or help urgently.',
    es: 'Alguien dice ser un familiar en apuros',
    en: 'Someone claims to be a relative in trouble',
  },
  secrecy: {
    weight: 0.5,
    prompt: 'The other party tells the user not to hang up, not to tell anyone, or to lie to the bank or family.',
    es: 'Te piden guardar el secreto o no colgar',
    en: 'They tell you to keep it secret or stay on the line',
  },
  suspicious_link: {
    weight: 0.4,
    prompt: 'An unsolicited message pushes the user to open a link, scan a QR code or open an attachment.',
    es: 'Mandan un enlace que no pediste',
    en: 'They sent a link you did not ask for',
  },
  too_good: {
    weight: 0.4,
    prompt: 'An unexpected prize, guaranteed investment return, easy high-paying job or unrealistic bargain.',
    es: 'La oferta es demasiado buena',
    en: 'The offer is too good to be true',
  },
  threat: {
    weight: 0.35,
    prompt: 'Threats of arrest, lawsuit, deportation, harm, account closure, service cut-off or exposure of private material.',
    es: 'Hay amenazas o consecuencias graves',
    en: 'There are threats of serious consequences',
  },
  urgency: {
    weight: 0.25,
    prompt: 'Artificial time pressure: act now, within minutes, last chance.',
    es: 'Te presionan para actuar de inmediato',
    en: 'They pressure you to act right away',
  },
  impersonation: {
    weight: 0.25,
    prompt: 'An UNSOLICITED contact claims to be a bank, government office, police, courier, utility or well-known company.',
    es: 'Dicen ser de una institución sin que tú los buscaras',
    en: 'They claim to be an institution you did not contact',
  },
};

export const SIGNAL_IDS = Object.keys(SIGNALS);

// What has already happened to the user. Drives the emergency steps.
export const EXPOSURES = {
  paid: 'The user already sent or paid money.',
  shared_code: 'The user already gave a verification code.',
  shared_credentials: 'The user already gave a password, PIN, CVV or card number, or typed them on a linked page.',
  installed_app: 'The user already installed an app, shared their screen or gave remote access.',
  shared_personal: 'The user already gave other personal data (ID, address, date of birth, photos of documents).',
};

export const EXPOSURE_IDS = Object.keys(EXPOSURES);
