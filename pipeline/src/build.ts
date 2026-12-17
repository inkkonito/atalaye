/**
 * Nightly job: writes web/public/data/{date}.geojson and meta.json from yesterday to 7 days ahead.
 * Usage: npm run build:data [-- --refresh]
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { classify } from './classify/rules.ts'
import { loadConfig, loadLively, loadZones, type Venue } from './config.ts'
import { dedupe } from './dedupe/dedupe.ts'
import { estimate } from './estimate/estimate.ts'
import { exclusion } from './exclude/exclude.ts'
import { livelyAreas } from './lively/lively.ts'
import { marketHours } from './markets/markets.ts'
import { DayFile, Gathering, LivelyFile, Meta } from './model.ts'
import { clipToWindow, eachDay } from './normalise/period.ts'
import { toSession, type Session } from './normalise/record.ts'
import { addDays, localParts, occurrence } from './normalise/time.ts'
import { readApi } from './sources/datatourisme-api.ts'
import { readFiles } from './sources/datatourisme-files.ts'
import { countUpcoming, isBroken, type EventSource, type SourceEvent } from './sources/event-source.ts'
import { fold, mentions } from './text.ts'
import { zoneFor } from './zones/zones.ts'

const DAYS_AHEAD = 7
const LARGE_VENUE = 500
const MAX_CSV_AGE_MS = 20 * 3_600_000
const LICENCE = 'Licence Ouverte 2.0'

const root = path.resolve(import.meta.dirname, '../..')
const cache = path.join(root, '.cache/datatourisme')
const out = path.join(root, 'web/public/data')
const { territory, estimation, venues, fixtures, markets, lively } = await loadConfig(root)
const zones = await loadZones(root)
const livelyOutlines = await loadLively(root)
const now = new Date()
const today = localParts(now, territory.timezone).date
// Yesterday too: after midnight the map still needs the parties that started the evening before.
const window = { start: addDays(today, -1), end: addDays(today, DAYS_AHEAD) }

const metaFile = path.join(out, 'meta.json')
const previous = existsSync(metaFile) ? Meta.safeParse(JSON.parse(await readFile(metaFile, 'utf8'))).data : undefined

/** The API when there is a key and it answers well, the public files otherwise. */
async function readSource(): Promise<EventSource> {
  const key = process.env['DATATOURISME_API_KEY']
  if (key) {
    try {
      const api = await readApi(key, territory.communes)
      const count = countUpcoming(api, today)
      if (!isBroken(count, previous?.sourceEvents)) return api
      throw new Error(`DATAtourisme API: only ${count} upcoming events, ${previous?.sourceEvents ?? 'none'} before`)
    } catch (error) {
      // "::warning::" shows up on the GitHub run page.
      console.warn(`::warning::${error instanceof Error ? error.message : String(error)}. Using the public files instead.`)
    }
  }
  return readFiles(cache, process.argv.includes('--refresh') ? 0 : MAX_CSV_AGE_MS, territory.communes, territory.departement)
}

const source = await readSource()
if (source.rejected.length) console.warn(`${source.rejected.length} events rejected, first: ${source.rejected[0]}`)
const sourceEvents = countUpcoming(source, today)
if (isBroken(sourceEvents, previous?.sourceEvents)) {
  throw new Error(`Only ${sourceEvents} upcoming events in the source, ${previous?.sourceEvents ?? 'none'} before. Keeping the last good files.`)
}

const venueAt = (address: string, insee: string) => venues.find((v) => v.insee === insee && v.match.some((m) => mentions(address, m)))
const dropped: Record<string, number> = {}
const kept: { event: SourceEvent; venue: Venue | undefined }[] = []
for (const event of source.events) {
  if (!clipToWindow(event.ranges, window).length) continue
  const venue = venueAt(event.address, event.insee)
  const reason = exclusion(event.title, event.types, event.address, (venue?.capacity ?? 0) >= LARGE_VENUE)
  if (reason) dropped[reason] = (dropped[reason] ?? 0) + 1
  else kept.push({ event, venue })
}

const gatherings: Gathering[] = []
const idOf = (...parts: string[]) => createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16)
let failures = 0

for (const { event, venue } of kept) {
  let sessions: Session[]
  try {
    sessions = await source.sessionsOf(event)
  } catch (error) {
    failures++
    console.warn(`No hours for ${event.title}: ${error instanceof Error ? error.message : String(error)}`)
    sessions = event.ranges.map((r) => toSession(r.start, r.end))
  }
  const full = /\bcomplet\b/.test(fold(event.title))
  const title = event.title.replace(/\s+/g, ' ').replace(/\s*-\s*complet\s*$/i, '').trim()
  const { category, rule } = classify(title, event.types, venue)
  const crowd = estimate(rule, venue, full, estimation)
  const zone = zoneFor({ ...event, venueId: venue?.id }, zones)
  for (const s of sessions) {
    for (const range of clipToWindow([{ start: s.startDate, end: s.endDate }], window)) {
      for (const day of eachDay(range)) {
        gatherings.push({
          id: idOf(event.uri, day, s.startTime ?? ''),
          title, category, crowd,
          venue: { name: venue?.name ?? event.address, lat: event.lat, lng: event.lng, insee: event.insee, ...(venue && { venueId: venue.id }), ...(zone && { zone }) },
          ...occurrence(day, s.startTime, s.endTime, estimation.rules[rule].hours, territory.timezone),
          status: full ? 'full' : 'scheduled',
          sources: [{ name: `DATAtourisme, ${event.creator}`, url: event.uri, licence: LICENCE, fetchedAt: source.fetchedAt }],
        })
      }
    }
  }
}
if (failures > kept.length / 5) throw new Error(`${failures} of ${kept.length} records failed. Keeping the last good files.`)

for (const club of fixtures) {
  const venue = venues.find((v) => v.id === club.venue)
  if (!venue?.lat || !venue.lng) throw new Error(`fixtures.yaml: venue "${club.venue}" needs an entry with lat and lng in venues.yaml`)
  const zone = zoneFor({ lat: venue.lat, lng: venue.lng, address: venue.name, insee: venue.insee, venueId: venue.id }, zones)
  for (const match of club.matches.filter((m) => m.date >= window.start && m.date <= window.end)) {
    gatherings.push({
      id: idOf(club.source, match.date, match.against),
      title: `${club.home}\u00a0– ${match.against}`,
      category: 'sport',
      venue: { name: venue.name, lat: venue.lat, lng: venue.lng, insee: venue.insee, venueId: venue.id, ...(zone && { zone }) },
      ...occurrence(match.date, match.time ?? null, null, estimation.rules.sport.hours, territory.timezone),
      crowd: estimate('sport', venue, false, estimation),
      status: 'scheduled',
      sources: [{ name: new URL(club.source).hostname, url: club.source, licence: 'Saisie manuelle', fetchedAt: now.toISOString() }],
    })
  }
}

for (const market of markets) {
  const { title, place, insee, lat, lng } = market
  const zone = zoneFor({ lat, lng, address: place, insee }, zones)
  for (const day of eachDay(window)) {
    for (const { from, to } of marketHours(market, day)) {
      gatherings.push({
        id: idOf(title, insee, day, from), title, category: 'market',
        venue: { name: place, lat, lng, insee, ...(zone && { zone }) },
        ...occurrence(day, from, to, estimation.rules.market.hours, territory.timezone),
        crowd: estimate('market', undefined, false, estimation),
        status: 'scheduled',
        sources: [{ name: new URL(market.source).hostname, url: market.source, licence: 'Saisie manuelle', fetchedAt: now.toISOString() }],
      })
    }
  }
}

const isShown = (g: Gathering) => (g.crowd.low + g.crowd.high) / 2 >= estimation.hiddenBelow
const days = eachDay(window).map((date) => {
  const list = dedupe(gatherings.filter((g) => localParts(new Date(g.start), territory.timezone).date === date))
  const geojson: DayFile = DayFile.parse({
    type: 'FeatureCollection',
    features: list.map((g) => ({ type: 'Feature', id: g.id, geometry: { type: 'Point', coordinates: [g.venue.lng, g.venue.lat] }, properties: g })),
  })
  return { date, geojson, total: list.length, shown: list.filter(isShown).length }
})
const livelyFile = LivelyFile.parse(livelyAreas(lively, livelyOutlines, eachDay(window), days.flatMap((d) => d.geojson.features.map((f) => f.properties)), territory.timezone))
const meta = Meta.parse({
  generatedAt: now.toISOString(),
  territory: { id: territory.id, name: territory.name, communes: territory.communes, ...territory.map, timezone: territory.timezone },
  hiddenBelow: estimation.hiddenBelow,
  sourceEvents,
  days: days.map(({ date, total, shown }) => ({ date, total, shown })),
  dropped,
  attribution: [
    { name: 'DATAtourisme', url: 'https://www.datatourisme.fr/', licence: LICENCE, updatedAt: source.fetchedAt },
    { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0', updatedAt: livelyOutlines.fetchedAt },
  ],
})

// Everything is valid: only now replace the published files.
await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })
for (const d of days) await writeFile(path.join(out, `${d.date}.geojson`), JSON.stringify(d.geojson))
await writeFile(path.join(out, 'lively.geojson'), JSON.stringify(livelyFile))
await writeFile(metaFile, JSON.stringify(meta))
const places = new Map(days.flatMap((d) => d.geojson.features).map(({ properties: g }) => [g.venue.name, !!g.venue.zone]))
console.table(meta.days)
console.log(`${[...places.values()].filter(Boolean).length} of ${places.size} places have an outline`)
console.log({ source: source.name, dropped, failures, sourceEvents })
