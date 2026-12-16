import { z } from 'zod'

const CORE = 'https://www.datatourisme.fr/ontology/core#'
const Graph = z.array(z.looseObject({ '@id': z.string() }))
const Refs = z.array(z.object({ '@id': z.string() })).default([])
const Value = z.array(z.object({ '@value': z.string() })).optional()

function node(json: unknown, uri: string) {
  const found = Graph.parse(json).find((n) => n['@id'] === uri)
  if (!found) throw new Error(`Record ${uri} is missing from its own graph`)
  return found
}

/** Links from an event to its period records. */
export function periodUris(eventJson: unknown, uri: string): string[] {
  return Refs.parse(node(eventJson, uri)[`${CORE}takesPlaceAt`]).map((r) => r['@id'])
}

/** Same meaning as `timeQuality` in the PRD. */
export type TimeQuality = 'exact' | 'end_assumed' | 'date_only'
export type Session = {
  startDate: string
  endDate: string
  startTime: string | null
  endTime: string | null
  timeQuality: TimeQuality
}

export function parseSession(periodJson: unknown, uri: string): Session {
  const record = node(periodJson, uri)
  const read = (key: string) => Value.parse(record[CORE + key])?.[0]?.['@value'] ?? null
  const startDate = read('startDate')
  const endDate = read('endDate') ?? startDate
  if (!startDate || !endDate) throw new Error(`Period ${uri} has no start date`)
  return toSession(startDate, endDate, read('startTime'), read('endTime'))
}

export function toSession(startDate: string, endDate?: string | null, start?: string | null, end?: string | null): Session {
  const startTime = start?.slice(0, 5) || null
  const endTime = end?.slice(0, 5) || null
  return { startDate, endDate: endDate ?? startDate, startTime, endTime, timeQuality: !startTime ? 'date_only' : endTime ? 'exact' : 'end_assumed' }
}
