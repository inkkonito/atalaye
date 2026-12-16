import { fold } from '../text.ts'

export type Exclusion = 'cancelled' | 'postponed' | 'sensitive' | 'children_only' | 'no_single_place' | 'not_an_event'

const VAGUE_PLACE = /^(en ville|dans la ville\b.*|divers lieux|quartiers de .*|)$/
const SENSITIVE = /\b(messe|pelerinage|procession|culte|priere|veillee pascale|meeting|syndicat|syndical|manifestation (contre|pour)|rassemblement (contre|pour)|reunion publique|election|campagne electorale)\b/
const CHILDREN = /\b(enfants?|tout-petits|bebes?|doudous?|mere noel|jeune public|0-\d+ ans)\b/
/** Public events that also suit families: the feed tags them "ChildrensEvent" as well. */
const OPEN_TO_ALL = ['Parade', 'Market']

/**
 * Decides what never reaches the published files (PRD section 5).
 * The "ChildrensEvent" tag alone is too broad: it also covers street parades and
 * theatre plays for everyone, so those are kept. In doubt, an event is dropped.
 */
export function exclusion(title: string, types: string[], address: string, largeVenue: boolean): Exclusion | null {
  const t = fold(title)
  if (/\b(annulee?s?|cancelad[ao])\b/.test(t)) return 'cancelled'
  if (/\breportee?s?\b/.test(t)) return 'postponed'
  if (/^abonnements?\b/.test(t)) return 'not_an_event'
  if (SENSITIVE.test(t)) return 'sensitive'
  if (CHILDREN.test(t)) return 'children_only'
  if (types.includes('ChildrensEvent') && !largeVenue && !types.some((x) => OPEN_TO_ALL.includes(x))) return 'children_only'
  if (VAGUE_PLACE.test(fold(address))) return 'no_single_place'
  return null
}
