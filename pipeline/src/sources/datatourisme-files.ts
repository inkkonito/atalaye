import path from 'node:path'
import { communeLookup } from '../normalise/commune.ts'
import { parsePeriods } from '../normalise/period.ts'
import { parseSession, periodUris, type Session } from '../normalise/record.ts'
import { coreTypes, downloadCsv, readCsv } from './datatourisme-csv.ts'
import type { EventSource, SourceEvent } from './event-source.ts'
import { fetchRecord } from './fetch-record.ts'

/** The way that needs no key: the regional CSV, then one public page per event for the hours. Slower, used when the API fails. */
export async function readFiles(cache: string, maxAgeMs: number, communes: Record<string, string>, departement: string): Promise<EventSource> {
  const { file, meta } = await downloadCsv(cache, maxAgeMs)
  const toInsee = communeLookup(communes, departement)
  const events: SourceEvent[] = []
  const updated = new Map<string, string>()
  const { invalid } = await readCsv(file, (row) => {
    const insee = toInsee(row.Code_postal_et_commune)
    const types = coreTypes(row.Categories_de_POI)
    if (!insee || !types.includes('EntertainmentAndEvent')) return
    const { ranges, problems } = parsePeriods(row.Periodes_regroupees)
    for (const p of problems) console.warn(`Period skipped, ${row.Nom_du_POI}: ${p}`)
    updated.set(row.URI_ID_du_POI, row.Date_de_mise_a_jour)
    events.push({
      uri: row.URI_ID_du_POI, title: row.Nom_du_POI, types, insee, address: row.Adresse_postale,
      lat: row.Latitude, lng: row.Longitude, creator: row.Createur_de_la_donnee, ranges,
    })
  })
  return {
    name: 'files', fetchedAt: meta.downloadedAt, events, rejected: invalid,
    async sessionsOf({ uri }) {
      // The folder name changes when the event is updated.
      const dir = path.join(cache, 'records', updated.get(uri) ?? 'unknown')
      const sessions: Session[] = []
      for (const period of periodUris(await fetchRecord(uri, dir, false), uri)) sessions.push(parseSession(await fetchRecord(period, dir, false), period))
      return sessions
    },
  }
}
