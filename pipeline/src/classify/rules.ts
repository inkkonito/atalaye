import type { RuleName, Venue } from '../config.ts'
import type { Category } from '../model.ts'
import { fold } from '../text.ts'

export type Classification = { category: Category; rule: RuleName }

/**
 * Rules-only classification: it must work with no API key (PRD section 8).
 * Titles come before types, because the feed types guided visits as "SportsEvent".
 */
export function classify(title: string, types: string[], venue: Venue | undefined): Classification {
  const t = fold(title)
  const is = (...names: string[]) => names.some((n) => types.includes(n))
  const stage: RuleName = venue?.seating === 'standing' ? 'standing' : 'seated'

  if (is('Exhibition')) return { category: 'exhibition', rule: 'exhibition' }
  if (/^visit[ea]|balade|jeu de piste|rallye|embarquez|street art|atelier|rendez-vous de la boutique/.test(t)) return { category: 'other', rule: 'small' }
  if (/conference|rencontre avec/.test(t)) return { category: 'conference', rule: 'seated' }
  if (is('Market', 'GarageSale', 'BricABrac') || /\bmarches?\b|\bpuces\b/.test(t)) return { category: 'market', rule: 'market' }
  if (is('Parade') || /\bdefile\b/.test(t)) return { category: 'festival', rule: 'parade' }
  if (/\bbain\b|ours blancs|noel de saint charles/.test(t)) return { category: 'festival', rule: 'festival' }
  if (is('SportsCompetition') || /challenge cup|top 14|pro d2/.test(t)) return { category: 'sport', rule: 'sport' }
  if (/\bsalon\b|\bloto\b|\w*trail\b/.test(t)) return { category: 'other', rule: 'fair' }
  if (is('Concert', 'Opera')) return { category: 'concert', rule: stage }
  if (is('ShowEvent', 'TheaterEvent', 'ScreeningEvent')) return { category: 'show', rule: stage }
  return { category: 'other', rule: 'unknown' }
}
