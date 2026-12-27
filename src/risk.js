import { SIGNALS } from './signals.js';

export const HIGH = 60;
export const CAUTION = 25;

/**
 * Combine warning signs into a 0-100 score.
 * Each sign closes part of the remaining gap to 100, so several weak signs add
 * up but never overflow. Any critical sign is high risk by itself.
 *
 * @param {{id: string}[]} signals
 * @param {{verifiedIndependently?: boolean, enoughInfo?: boolean}} [context]
 * @returns {{score: number, level: 'unknown'|'low'|'caution'|'high'}}
 */
export function assessRisk(signals, { verifiedIndependently = false, enoughInfo = false } = {}) {
  const ids = [...new Set(signals.map((s) => s.id))].filter((id) => Object.hasOwn(SIGNALS, id));
  const critical = ids.some((id) => SIGNALS[id].critical);

  let gap = 1;
  for (const id of ids) gap *= 1 - SIGNALS[id].weight;
  let score = 100 * (1 - gap);

  // Reaching the institution through a number the user already trusted lowers
  // the risk, but never excuses a critical request.
  // Calling a relative proves nothing about the stranger who used their name.
  if (verifiedIndependently && !critical && !ids.includes('family_emergency')) score *= 0.4;
  score = Math.round(score);

  let level;
  if (critical || score >= HIGH) level = 'high';
  else if (score >= CAUTION) level = 'caution';
  else if (ids.length > 0 || enoughInfo) level = 'low';
  else level = 'unknown';

  return { score, level };
}
