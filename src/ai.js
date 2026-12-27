// Uses every AI provider whose key is set, in this order: when one is busy or
// out of quota, the next one answers.
import { analyse as gemini } from './gemini.js';
import { analyse as openaiStyle } from './openai-style.js';

const KEYS = { gemini: 'GEMINI_API_KEY', groq: 'GROQ_API_KEY', openrouter: 'OPENROUTER_API_KEY' };

const available = () => Object.keys(KEYS).filter((name) => process.env[KEYS[name]]);

export const provider = () => available()[0] ?? null;

export async function analyse(transcript, options = {}) {
  const errors = [];
  for (const service of available()) {
    const apiKey = process.env[KEYS[service]];
    try {
      return await (service === 'gemini'
        ? gemini(transcript, { ...options, apiKey })
        : openaiStyle(transcript, { ...options, service, apiKey }));
    } catch (error) {
      errors.push(`${service}: ${error.message}`);
    }
  }
  throw new Error(errors.join(' || ') || 'no AI key is set');
}
