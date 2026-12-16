import type { DateRange } from '../normalise/period.ts'
import type { Session } from '../normalise/record.ts'

/** One DATAtourisme event, whichever way it was read. */
export type SourceEvent = {
  uri: string
  title: string
  types: string[]
  insee: string
  address: string
  lat: number
  lng: number
  creator: string
  ranges: DateRange[]
}
export type EventSource = {
  name: 'api' | 'files'
  fetchedAt: string
  events: SourceEvent[]
  rejected: string[]
  /** Dates with their hours. Can be slow: call it only for events inside the window. */
  sessionsOf: (event: SourceEvent) => Promise<Session[]>
}

export const countUpcoming = (source: EventSource, today: string) => source.events.filter((e) => e.ranges.some((r) => r.end >= today)).length
/** A feed that lost more than half of its events since last time is broken, not quiet. */
export const isBroken = (count: number, previous: number | undefined) => count === 0 || (previous !== undefined && count < previous / 2)
