/**
 * Rough ranking for the M0 report only: "is this likely to exceed 50 people?".
 * It is not the M2 estimator. Ranges are the PRD section 8 starting values, which
 * are guesses, applied to a venue capacity when there is a source for it.
 */
export type Venue = { match: RegExp; name: string; capacity: number; source: string }

export const VENUES: Venue[] = [
  { match: /gare du midi/i, name: 'Gare du Midi', capacity: 1354, source: 'https://www.tourisme64.com/activites/biarritz/LOIAQU064FS000AU-la-gare-du-midi' },
  { match: /patinoire de la barre/i, name: 'Patinoire de La Barre', capacity: 1080, source: 'https://equipements.sports.gouv.fr/explore/dataset/data-es/' },
  { match: /th[ée][âa]tre du casino/i, name: 'Théâtre du Casino', capacity: 730, source: 'https://www.billetreduc.com/theatre-du-casino-municipal/s/3465/exsalle.htm' },
  { match: /th[ée][âa]tre michel portal/i, name: 'Théâtre Michel Portal', capacity: 592, source: 'https://www.scenenationale.fr/fileadmin/Salles/theatre-michel-portal/ft_theatre_michel_portal_-_bayonne-V2.pdf' },
  { match: /colis[ée]e/i, name: 'Le Colisée', capacity: 189, source: 'https://www.biarritz.fr/fileadmin/user_upload/biarritz/Ville/telechargements/CULTURE/FICHE-TECHNIQUE-SALLE-SPECTACLE-COLISEE.pdf' },
  { match: /luna negra/i, name: 'La Luna Negra', capacity: 100, source: 'https://www.billetreduc.com/4057/salle.htm' },
]

export type Verdict = 'likely' | 'possible' | 'unlikely' | 'unknown' | 'excluded'
export type Ranking = { verdict: Verdict; kind: string; low: number; high: number; why: string }

const range = (kind: string, low: number, high: number, why: string): Ranking => ({
  verdict: low >= 50 ? 'likely' : high >= 50 ? 'possible' : 'unlikely',
  kind, low, high, why,
})
const bare = (verdict: Verdict, kind: string, why: string): Ranking => ({ verdict, kind, low: 0, high: 0, why })

/** Titles are tested before types: in this feed guided tours are typed "SportsEvent". */
export function rank(title: string, types: string[], address: string): Ranking {
  const is = (...names: string[]) => names.some((n) => types.includes(n))
  const venue = VENUES.find((v) => v.match.test(address))

  if (/annul[ée]|cancelad|report[ée]e?\b/i.test(title)) return bare('excluded', 'cancelled', 'cancelled or postponed, stated in the title')
  if (/^abonnement/i.test(title)) return bare('excluded', 'not an event', 'season ticket, not a gathering')
  if (placeKind(address) === 'vague') return bare('excluded', 'no single place', `programme without one location ("${address}")`)
  if (is('Exhibition')) return range('exhibition', 10, 60, 'exhibition, PRD default 10 to 60')
  if (/^visit[ea]|balade|jeu de piste|rallye|embarquez|patrimoine/i.test(title)) return bare('unlikely', 'guided visit', 'guided visit or small outing, limited group')
  if (/atelier|rendez-vous de la boutique/i.test(title)) return bare('unlikely', 'workshop', 'workshop or shop meeting, limited places')
  if (is('Market', 'GarageSale', 'BricABrac') || /march[ée]/i.test(title)) return range('market', 100, 600, 'market, PRD default 100 to 600')
  if (is('Parade') || /\bbain\b|ours blancs|no[ëe]l de saint charles/i.test(title))
    return range('street event', 300, 2000, 'public street or beach event, PRD default 300 to 2,000 (probably too high for the small ones)')
  if (is('SportsCompetition') && venue)
    return range('sport', Math.round(venue.capacity * 0.5), Math.round(venue.capacity * 0.95), `match at ${venue.name}, about ${venue.capacity} places × 0.5 to 0.95`)
  if (is('SportsCompetition') || /challenge cup|top 14|pro d2/i.test(title))
    return range('sport', 200, 1000, 'match, stadium capacity not sourced yet, PRD default 200 to 1,000 (too low for professional rugby)')
  if (/\bsalon\b|\bloto\b|trail\b/i.test(title)) return range('fair or mass event', 100, 600, 'trade fair, lotto or race: no PRD default, market range used')
  if (is('ShowEvent', 'Concert', 'TheaterEvent', 'ScreeningEvent')) {
    const soldOut = /complet\b/i.test(title) ? '; title says sold out' : ''
    if (venue) return range('show', Math.round(venue.capacity * 0.5), Math.round(venue.capacity * 0.9), `show at ${venue.name}, about ${venue.capacity} places × 0.5 to 0.9${soldOut}`)
    return range('show', 50, 250, `show or concert, venue capacity unknown, PRD default 50 to 250${soldOut}`)
  }
  return bare('unknown', 'unclassified', 'the types and title do not say enough')
}

export type PlaceKind = 'venue' | 'public place' | 'street only' | 'vague'
const VAGUE = /^(en ville|dans la ville\b.*|divers lieux|quartiers de \w+)$/i
const VENUE = /gare du midi|th[ée][âa]tre|salle|mus[ée]e|m[ée]diath[èe]que|h[ôo]tel|[ée]glise|chapelle|patinoire|office de tourisme|oficina de turismo|casino|aquarium|cit[ée] de|galerie|villa|gymnase|centre culturel|colis[ée]e|prohibido|[ée]curies|chantier|car[ée]nage|didam|ciap|atelier|mendi|club|halles/i
const PUBLIC = /place|esplanade|plage|square|parvis|quartier|jardin public|bastion|quai/i

/** The CSV mixes venue and street in one text with no separator, so this is a word-based guess. */
export function placeKind(address: string): PlaceKind {
  const text = address.trim()
  if (text === '' || VAGUE.test(text)) return 'vague'
  if (VENUE.test(text)) return 'venue'
  return PUBLIC.test(text) ? 'public place' : 'street only'
}

/** Sessions and sub-events of one gathering share this key: same first part of the title, same spot (about 100 m). */
export function gatheringKey(title: string, lat: number, lng: number): string {
  const head = title.split(/\s+-\s+|\s*:\s+|,\s+/)[0] ?? title
  return `${head.toLowerCase().replace(/\s+/g, ' ').trim()}@${lat.toFixed(3)},${lng.toFixed(3)}`
}
