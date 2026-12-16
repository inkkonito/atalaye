/** M0 data check. Usage: npm run m0 [-- --refresh]. Writes docs/M0-report.md. */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { inseeFromCommune, TERRITORY } from '../normalise/commune.ts'
import { clipToWindow, eachDay, parsePeriods } from '../normalise/period.ts'
import { parseSession, periodUris, type Session } from '../normalise/record.ts'
import { coreTypes, downloadCsv, readCsv } from '../sources/datatourisme-csv.ts'
import { fetchRecord } from '../sources/fetch-record.ts'
import { gatheringKey, placeKind, rank } from './rank.ts'
import { isOneOff, renderReport, type LocalEvent, type Stats } from './report.ts'

const WINDOW = { start: '2026-12-17', end: '2027-01-03' }
const root = path.resolve(import.meta.dirname, '../../..')
const cache = path.join(root, '.cache/datatourisme')
const refresh = process.argv.includes('--refresh')

const { file, meta } = await downloadCsv(cache, refresh ? 0 : Infinity)
const stats: Stats = {
  window: WINDOW, meta, total: 0, invalidRows: [], periods: 0, unknownFormat: 0, reversed: 0,
  localEvents: 0, localPeriodProblems: 0, localDescriptions: 0, postcodeTrap: 0, recordFailures: [], dateMismatches: 0, oneOffs: [],
}
const candidates: Omit<LocalEvent, 'sessions'>[] = []

const { total, invalid } = await readCsv(file, (row, rawLine) => {
  const { ranges, problems } = parsePeriods(row.Periodes_regroupees)
  const reversed = problems.filter((p) => p.startsWith('ends before')).length
  stats.periods += ranges.length + problems.length
  stats.reversed += reversed
  stats.unknownFormat += problems.length - reversed
  if (Object.keys(TERRITORY).some((code) => row.Code_postal_et_commune.startsWith(`${code}#`))) stats.postcodeTrap++

  const insee = inseeFromCommune(row.Code_postal_et_commune)
  const types = coreTypes(row.Categories_de_POI)
  if (!insee || !types.includes('EntertainmentAndEvent')) return
  stats.localEvents++
  stats.localPeriodProblems += problems.length
  if (row.Description.trim()) stats.localDescriptions++
  const ranking = rank(row.Nom_du_POI, types, row.Adresse_postale)
  const key = gatheringKey(row.Nom_du_POI, row.Latitude, row.Longitude)
  if (ranking.verdict === 'likely' && isOneOff(ranges)) stats.oneOffs.push({ key, ranking, days: ranges.flatMap(eachDay) })
  const inWindow = clipToWindow(ranges, WINDOW)
  if (!inWindow.length) return
  candidates.push({
    title: row.Nom_du_POI.replace(/\s+/g, ' ').trim(), types, insee, address: row.Adresse_postale,
    uri: row.URI_ID_du_POI, rawLine, ranges, inWindow,
    place: placeKind(row.Adresse_postale),
    ranking, key,
  })
})
stats.total = total
stats.invalidRows = invalid

const events: LocalEvent[] = []
for (const candidate of candidates) {
  const sessions: Session[] = []
  try {
    const records = path.join(cache, 'records')
    const eventJson = await fetchRecord(candidate.uri, records, refresh)
    for (const uri of periodUris(eventJson, candidate.uri)) {
      sessions.push(parseSession(await fetchRecord(uri, records, refresh), uri))
    }
    const same = candidate.ranges.every((r) => sessions.some((s) => s.startDate === r.start && s.endDate === r.end))
    if (!same) stats.dateMismatches++
  } catch (error) {
    stats.recordFailures.push(`${candidate.title}: ${error instanceof Error ? error.message : String(error)}`)
  }
  events.push({ ...candidate, sessions })
}

await mkdir(path.join(root, 'docs'), { recursive: true })
await writeFile(path.join(root, 'docs/M0-report.md'), renderReport(events, stats))
console.log(`docs/M0-report.md written: ${events.length} events, ${stats.recordFailures.length} record failures`)
