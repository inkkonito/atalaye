/**
 * Nightly job: writes web/public/data/{date}.geojson and meta.json from yesterday to 7 days ahead.
 * Usage: npm run build:data [-- --refresh]
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { classify } from './classify/rules.ts'
import { loadConfig, type Venue } from './config.ts'
import { dedupe } from './dedupe/dedupe.ts'
import { estimate } from './estimate/estimate.ts'
import { exclusion } from './exclude/exclude.ts'
import { DayFile, Gathering, Meta } from './model.ts'
import { communeLookup } from './normalise/commune.ts'
import { clipToWindow, eachDay, parsePeriods } from './normalise/period.ts'
import { parseSession, periodUris, type Session } from './normalise/record.ts'
import { addDays, localParts, occurrence } from './normalise/time.ts'
import { coreTypes, downloadCsv, readCsv, type CsvRow } from './sources/datatourisme-csv.ts'
import { fetchRecord } from './sources/fetch-record.ts'
import { fold, mentions } from './text.ts'

const DAYS_AHEAD = 7
const LARGE_VENUE = 500
const MAX_CSV_AGE_MS = 20 * 3_600_000
const LICENCE = 'Licence Ouverte 2.0'

const root = path.resolve(import.meta.dirname, '../..')
const cache = path.join(root, '.cache/datatourisme')
const out = path.join(root, 'web/public/data')
const { territory, estimation, venues, fixtures } = await loadConfig(root)
const now = new Date()
const today = localParts(now, territory.timezone).date
// Yesterday too: after midnight the map still needs the parties that started the evening before.
const window = { start: addDays(today, -1), end: addDays(today, DAYS_AHEAD) }

const { file, meta: csv } = await downloadCsv(cache, process.argv.includes('--refresh') ? 0 : MAX_CSV_AGE_MS)
const toInsee = communeLookup(territory.communes, territory.departement)
const venueAt = (address: string, insee: string) => venues.find((v) => v.insee === insee && v.match.some((m) => mentions(address, m)))

const rows: { row: CsvRow; insee: string; types: string[]; venue: Venue | undefined }[] = []
const dropped: Record<string, number> = {}
const drop = (reason: string) => { dropped[reason] = (dropped[reason] ?? 0) + 1 }
let sourceEvents = 0

const { total, invalid } = await readCsv(file, (row) => {
  const insee = toInsee(row.Code_postal_et_commune)
  const types = coreTypes(row.Categories_de_POI)
  if (!insee || !types.includes('EntertainmentAndEvent')) return
  const { ranges, problems } = parsePeriods(row.Periodes_regroupees)
  for (const p of problems) console.warn(`Period skipped, ${row.Nom_du_POI}: ${p}`)
  if (ranges.some((r) => r.end >= today)) sourceEvents++
  if (!clipToWindow(ranges, window).length) return
  const venue = venueAt(row.Adresse_postale, insee)
  const reason = exclusion(row.Nom_du_POI, types, row.Adresse_postale, (venue?.capacity ?? 0) >= LARGE_VENUE)
  if (reason) return drop(reason)
  rows.push({ row, insee, types, venue })
})
if (invalid.length) console.warn(`${invalid.length} of ${total} rows rejected, first: ${invalid[0]}`)

const metaFile = path.join(out, 'meta.json')
const previous = existsSync(metaFile) ? Meta.safeParse(JSON.parse(await readFile(metaFile, 'utf8'))).data : undefined
if (sourceEvents === 0 || (previous && sourceEvents < previous.sourceEvents / 2)) {
  throw new Error(`Only ${sourceEvents} upcoming events in the source, ${previous?.sourceEvents ?? 'none'} before. Keeping the last good files.`)
}

/** The public record has the hours that the CSV lacks. The folder name changes when the event is updated. */
async function sessionsOf(row: CsvRow): Promise<Session[]> {
  const dir = path.join(cache, 'records', row.Date_de_mise_a_jour)
  const event = await fetchRecord(row.URI_ID_du_POI, dir, false)
  const sessions: Session[] = []
  for (const uri of periodUris(event, row.URI_ID_du_POI)) sessions.push(parseSession(await fetchRecord(uri, dir, false), uri))
  return sessions
}

const gatherings: Gathering[] = []
const idOf = (...parts: string[]) => createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 16)
let failures = 0

for (const { row, insee, types, venue } of rows) {
  let sessions: Session[]
  try {
    sessions = await sessionsOf(row)
  } catch (error) {
    failures++
    console.warn(`No hours for ${row.Nom_du_POI}: ${error instanceof Error ? error.message : String(error)}`)
    sessions = parsePeriods(row.Periodes_regroupees).ranges.map((r) => ({ startDate: r.start, endDate: r.end, startTime: null, endTime: null, timeQuality: 'date_only' }))
  }
  const full = /\bcomplet\b/.test(fold(row.Nom_du_POI))
  const title = row.Nom_du_POI.replace(/\s+/g, ' ').replace(/\s*-\s*complet\s*$/i, '').trim()
  const { category, rule } = classify(title, types, venue)
  const crowd = estimate(rule, venue, full, estimation)
  for (const s of sessions) {
    for (const range of clipToWindow([{ start: s.startDate, end: s.endDate }], window)) {
      for (const day of eachDay(range)) {
        gatherings.push({
          id: idOf(row.URI_ID_du_POI, day, s.startTime ?? ''),
          title, category, crowd,
          venue: { name: venue?.name ?? row.Adresse_postale, lat: row.Latitude, lng: row.Longitude, insee, ...(venue && { venueId: venue.id }) },
          ...occurrence(day, s.startTime, s.endTime, estimation.rules[rule].hours, territory.timezone),
          status: full ? 'full' : 'scheduled',
          sources: [{ name: `DATAtourisme, ${row.Createur_de_la_donnee}`, url: row.URI_ID_du_POI, licence: LICENCE, fetchedAt: csv.downloadedAt }],
        })
      }
    }
  }
}
if (failures > rows.length / 5) throw new Error(`${failures} of ${rows.length} records failed. Keeping the last good files.`)

for (const club of fixtures) {
  const venue = venues.find((v) => v.id === club.venue)
  if (!venue?.lat || !venue.lng) throw new Error(`fixtures.yaml: venue "${club.venue}" needs an entry with lat and lng in venues.yaml`)
  for (const match of club.matches.filter((m) => m.date >= window.start && m.date <= window.end)) {
    gatherings.push({
      id: idOf(club.source, match.date, match.against),
      title: `${club.home}\u00a0– ${match.against}`,
      category: 'sport',
      venue: { name: venue.name, lat: venue.lat, lng: venue.lng, insee: venue.insee, venueId: venue.id },
      ...occurrence(match.date, match.time ?? null, null, estimation.rules.sport.hours, territory.timezone),
      crowd: estimate('sport', venue, false, estimation),
      status: 'scheduled',
      sources: [{ name: new URL(club.source).hostname, url: club.source, licence: 'Saisie manuelle', fetchedAt: now.toISOString() }],
    })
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
const meta = Meta.parse({
  generatedAt: now.toISOString(),
  territory: { id: territory.id, name: territory.name, communes: territory.communes, ...territory.map, timezone: territory.timezone },
  hiddenBelow: estimation.hiddenBelow,
  sourceEvents,
  days: days.map(({ date, total, shown }) => ({ date, total, shown })),
  dropped,
  attribution: [{ name: 'DATAtourisme', url: 'https://www.datatourisme.fr/', licence: LICENCE, updatedAt: csv.downloadedAt }],
})

// Everything is valid: only now replace the published files.
await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })
for (const d of days) await writeFile(path.join(out, `${d.date}.geojson`), JSON.stringify(d.geojson))
await writeFile(metaFile, JSON.stringify(meta))
console.table(meta.days)
console.log({ dropped, failures, sourceEvents })
