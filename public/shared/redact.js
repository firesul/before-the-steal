// Removes sensitive data BEFORE it leaves the browser. The server runs the same
// function again before calling the AI, so nothing depends on the client.

const RULES = [
  // email
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]'],
  // CURP and RFC (Mexican IDs)
  [/\b[A-Z]{4}\d{6}[A-Z]{6}[A-Z0-9]\d\b/gi, '[id]'],
  [/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/gi, '[id]'],
  // US social security number
  [/\b\d{3}[- ]\d{2}[- ]\d{4}\b/g, '[id]'],
];

// "código es 482913", "PIN: 1234", "code 48-29-13"
const SECRET_NUMBER = /((?:c[oó]digos?|codes?|nip|pin|cvv|cvc|otp|token|clave)(?![\p{L}])[^\d\n]{0,25})(\d(?:[ -]?\d){2,7})(?![\d])/giu;
// "482913 es el código"
const NUMBER_FIRST = /\b\d{4,8}(?=\s+(?:es|era|is|was)\s+(?:el|mi|the|my)\s+(?:c[oó]digo|code|nip|pin|otp)(?!\p{L}))/giu;
// "código: A7X-99Q": letters and digits together
const MIXED_CODE = /((?:c[oó]digo|code)(?:\s+(?:es|is))?\s*:?\s+)(?=[A-Z-]*\d)(?=[\d-]*[A-Z])[A-Z\d-]{5,12}(?![\p{L}\d])/giu;
// "password hunter2"
const PASSWORD_BARE = /((?:contrase[nñ]a|password|passcode)\s+)(?=[^\s\d]*\d)\S{4,}/giu;
// "mi contraseña es Gatito22", "password: hunter2"
const PASSWORD = /((?:contrase[nñ]a|password|passcode)(?:\s+(?:es|is|era|was)|\s*[:=])\s*)(\S+)/giu;
// card (13-19), CLABE (18), phone (10-13): any long run of digits
const LONG_NUMBER = /\+?\d(?:[ .()-]{0,2}\d){9,18}/g;

/** @param {string} text */
export function redact(text) {
  let out = String(text);
  for (const [pattern, label] of RULES) out = out.replace(pattern, label);
  out = out.replace(LONG_NUMBER, (match) => {
    const digits = match.replace(/\D/g, '').length;
    return digits >= 14 ? '[card/account]' : '[number]';
  });
  out = out.replace(SECRET_NUMBER, '$1[code]');
  out = out.replace(NUMBER_FIRST, '[code]');
  out = out.replace(MIXED_CODE, '$1[code]');
  out = out.replace(PASSWORD, '$1[password]');
  out = out.replace(PASSWORD_BARE, '$1[password]');
  return out;
}
