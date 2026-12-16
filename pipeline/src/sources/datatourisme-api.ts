import { setTimeout as sleep } from 'node:timers/promises'
import { z } from 'zod'
import { parsePeriods } from '../normalise/period.ts'
import { toSession, type Session } from '../normalise/record.ts'
import type { EventSource, SourceEvent } from './event-source.ts'

const ORIGIN = 'https://api.datatourisme.fr'
const FIELDS = 'uri,label,type,isLocatedAt,takesPlaceAt,hasBeenCreatedBy'
const MAX_PAGES = 50 // the quota is 1,000 requests an hour
const ATTEMPTS = 3

const ApiEvent = z.object({
  uri: z.url(),
  label: z.object({ '@fr': z.string().min(1) }),
  type: z.array(z.string()),
  isLocatedAt: z.array(z.object({
    geo: z.object({ latitude: z.number(), longitude: z.number() }),
    address: z.array(z.object({ streetAddress: z.array(z.string()).default([]), hasAddressCity: z.object({ insee: z.string() }) })).min(1),
  })).min(1),
  takesPlaceAt: z.array(z.object({ startDate: z.string(), endDate: z.string().optional(), startTime: z.string().optional(), endTime: z.string().optional() })).default([]),
  hasBeenCreatedBy: z.object({ legalName: z.string() }),
})
const Page = z.object({ objects: z.array(z.unknown()), meta: z.object({ total: z.number(), next: z.string().nullish() }) })

/** The API gives address lines in no fixed order. The place name comes first: it reads better, and exclude.ts looks for "Dans la ville" there. */
const placeFirst = (lines: string[]) => [...lines].sort((a, b) => Number(isStreet(a)) - Number(isStreet(b))).join(', ')
const isStreet = (line: string) => /^\d|^(rue|avenue|av\.?|boulevard|bd|place|quai|all[ée]e|chemin|route|esplanade|impasse|square|promenade)\b/i.test(line.trim())

export function parseApiEvent(json: unknown, communes: Record<string, string>): { event: SourceEvent; sessions: Session[] } | null {
  const raw = ApiEvent.parse(json)
  const place = raw.isLocatedAt.find((l) => l.address.some((a) => a.hasAddressCity.insee in communes))
  const address = place?.address.find((a) => a.hasAddressCity.insee in communes)
  if (!place || !address) return null
  const sessions = raw.takesPlaceAt.map((p) => toSession(p.startDate, p.endDate, p.startTime, p.endTime))
  const { ranges, problems } = parsePeriods(sessions.map((s) => `${s.startDate}<->${s.endDate}`).join('|'))
  if (problems.length) throw new Error(problems.join('; '))
  return {
    sessions,
    event: {
      uri: raw.uri, title: raw.label['@fr'], types: raw.type, insee: address.hasAddressCity.insee, address: placeFirst(address.streetAddress),
      lat: place.geo.latitude, lng: place.geo.longitude, creator: raw.hasBeenCreatedBy.legalName, ranges,
    },
  }
}

async function getPage(url: URL, key: string, pauseMs: number): Promise<z.infer<typeof Page>> {
  // `next` links come from the response: never send the key to another host.
  if (url.origin !== ORIGIN) throw new Error(`Unexpected API host: ${url.origin}`)
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { 'X-API-Key': key }, redirect: 'error', signal: AbortSignal.timeout(30_000) }).catch((error: unknown) => error as Error)
    if (response instanceof Response && response.ok) return Page.parse(await response.json())
    const problem = response instanceof Response ? `HTTP ${response.status}` : response.message
    const worthRetrying = !(response instanceof Response) || response.status === 429 || response.status >= 500
    if (!worthRetrying || attempt === ATTEMPTS) throw new Error(`DATAtourisme API: ${problem}`)
    await sleep(attempt * pauseMs)
  }
}

export async function readApi(key: string, communes: Record<string, string>, pauseMs = 2_000): Promise<EventSource> {
  const first = new URL('/v1/entertainmentAndEvent', ORIGIN)
  first.search = new URLSearchParams({
    page_size: '100', lang: 'fr', fields: FIELDS,
    filters: `isLocatedAt.address.hasAddressCity.insee[in]=${Object.keys(communes).join(',')}`,
  }).toString()

  const events = new Map<string, SourceEvent>()
  const sessions = new Map<string, Session[]>()
  const rejected: string[] = []
  let received = 0
  let total = 0
  let next: URL | null = first
  for (let page = 0; next; page++) {
    if (page === MAX_PAGES) throw new Error(`DATAtourisme API: more than ${MAX_PAGES} pages`)
    const { objects, meta } = await getPage(next, key, pauseMs)
    total = meta.total
    received += objects.length
    for (const json of objects) {
      try {
        const parsed = parseApiEvent(json, communes)
        if (!parsed) continue
        events.set(parsed.event.uri, parsed.event)
        sessions.set(parsed.event.uri, parsed.sessions)
      } catch (error) {
        rejected.push(error instanceof Error ? error.message.slice(0, 300) : String(error))
      }
    }
    next = meta.next ? new URL(meta.next, ORIGIN) : null
  }
  if (received < total) throw new Error(`DATAtourisme API: ${received} events received out of ${total}`)
  if (rejected.length > received / 5) throw new Error(`DATAtourisme API: ${rejected.length} of ${received} events rejected, first: ${rejected[0]}`)
  return { name: 'api', fetchedAt: new Date().toISOString(), events: [...events.values()], rejected, sessionsOf: async (e) => sessions.get(e.uri) ?? [] }
}
