import type { Estimation, RuleName, Venue } from '../config.ts'
import type { Gathering } from '../model.ts'

const LABEL: Record<RuleName, { fr: string; en: string }> = {
  seated: { fr: 'une salle assise', en: 'a seated venue' },
  standing: { fr: 'un concert debout', en: 'a standing concert' },
  sport: { fr: 'un match', en: 'a match' },
  exhibition: { fr: 'une exposition', en: 'an exhibition' },
  market: { fr: 'un marché', en: 'a market' },
  festival: { fr: 'une fête en plein air', en: 'an outdoor celebration' },
  parade: { fr: 'un défilé', en: 'a parade' },
  fair: { fr: 'un salon, un loto ou une course', en: 'a trade fair, lotto or race' },
  small: { fr: 'une visite ou un atelier en petit groupe', en: 'a small guided visit or workshop' },
  unknown: { fr: 'un événement de ce genre', en: 'an event like this' },
}
/** A wide round number is more honest than a precise one. */
export function roundCrowd(n: number): number {
  const step = n < 100 ? 10 : n < 1000 ? 50 : n < 10_000 ? 100 : 500
  return Math.round(n / step) * step
}
/** Rounding must not claim more people than the venue holds. */
function roundWithin(n: number, capacity: number): number {
  const rounded = roundCrowd(n)
  return rounded <= capacity ? rounded : Math.floor(capacity / 10) * 10
}
const pct = (n: number) => Math.round(n * 100)

export function estimate(rule: RuleName, venue: Venue | undefined, full: boolean, config: Estimation): Gathering['crowd'] {
  const { share, default: fallback } = config.rules[rule]
  if (venue && share) {
    const reasons = [{
      fr: `${venue.name} compte environ ${venue.capacity.toLocaleString('fr-FR')} places. Pour ${LABEL[rule].fr}, on compte ${pct(share[0])} à ${pct(share[1])} % de présents.`,
      en: `${venue.name} has about ${venue.capacity.toLocaleString('en-GB')} places. For ${LABEL[rule].en}, we count ${pct(share[0])} to ${pct(share[1])}% present.`,
    }]
    if (full) reasons.push({ fr: 'Annoncé complet : plutôt vers le haut de la fourchette.', en: 'Announced as sold out: probably near the top of the range.' })
    return { low: roundCrowd(venue.capacity * share[0]), high: roundWithin(venue.capacity * share[1], venue.capacity), confidence: 'medium', method: 'capacity', reasons }
  }
  return {
    low: fallback[0], high: fallback[1], confidence: 'low', method: 'category_default',
    reasons: [{
      fr: `Capacité du lieu inconnue. Fourchette habituelle pour ${LABEL[rule].fr}, pas encore vérifiée sur le terrain.`,
      en: `Venue capacity unknown. Usual range for ${LABEL[rule].en}, not yet checked in the field.`,
    }],
  }
}
