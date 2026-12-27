// Picks the AI provider from whichever key is set, in this order.
import { analyse as gemini } from './gemini.js';
import { analyse as openaiStyle } from './openai-style.js';

const KEYS = { gemini: 'GEMINI_API_KEY', groq: 'GROQ_API_KEY', openrouter: 'OPENROUTER_API_KEY' };

export const provider = () => Object.keys(KEYS).find((name) => process.env[KEYS[name]]) ?? null;

export async function analyse(transcript) {
  const service = provider();
  if (!service) throw new Error('no AI key is set');
  const apiKey = process.env[KEYS[service]];
  return service === 'gemini' ? gemini(transcript, { apiKey }) : openaiStyle(transcript, { service, apiKey });
}
