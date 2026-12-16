import { addDays, zonedIso } from '../../pipeline/src/normalise/time.ts'
import type { Gathering } from '../../pipeline/src/model.ts'
import { isTimed, metres, middle } from './lib.ts'

const FROM = '17:00'
const TO = '05:00'
const NEAR_M = 700
const STEP_MS = 15 * 60_000
const MIN_PEOPLE = 50
/** Below this, two events side by side change nothing for traffic or access. */
const MIN_TOGETHER = 100
const MAX_CLUSTERS = 3

export type Cluster = { from: number; to: number; gatherings: Gathering[]; low: number; high: number }
export type Brief = { from: number; to: number; rows: Gathering[]; biggest: Gathering | undefined; clusters: Cluster[]; noHours: Gathering[]; small: number }

export const eveningOf = (date: string, timeZone: string) => ({
  from: Date.parse(zonedIso(date, FROM, timeZone)), to: Date.parse(zonedIso(addDays(date, 1), TO, timeZone)),
})
/** At 1 in the morning, "this evening" is still the evening before. */
export function eveningDate(now: number, timeZone: string): string {
  const [date = '', time = ''] = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(now).split(' ')
  return time < TO ? addDays(date, -1) : date
}

const start = (g: Gathering) => Date.parse(g.start)
const end = (g: Gathering) => Date.parse(g.end)

/** Gatherings linked to each other by steps of at most NEAR_M. */
function neighbourhoods(list: Gathering[]): Gathering[][] {
  const left = new Set(list)
  const groups: Gathering[][] = []
  for (const first of list) {
    if (!left.delete(first)) continue
    const group = [first]
    for (const g of group) for (const other of [...left]) if (metres(g.venue, other.venue) <= NEAR_M) { left.delete(other); group.push(other) }
    groups.push(group)
  }
  return groups
}

/** Several crowds close together at the same moment, the heaviest first. Each gathering appears once. */
function findClusters(list: Gathering[], from: number, to: number): Cluster[] {
  const clusters: Cluster[] = []
  let left = list
  while (clusters.length < MAX_CLUSTERS) {
    let best: { group: Gathering[]; weight: number } | undefined
    for (let at = from; at <= to; at += STEP_MS) {
      for (const group of neighbourhoods(left.filter((g) => start(g) <= at && at < end(g)))) {
        const weight = group.reduce((sum, g) => sum + middle(g), 0)
        if (group.length > 1 && (!best || weight > best.weight)) best = { group, weight }
      }
    }
    if (!best) break
    const { group } = best
    clusters.push({
      from: Math.max(from, ...group.map(start)), to: Math.min(to, ...group.map(end)),
      gatherings: [...group].sort((a, b) => middle(b) - middle(a)),
      low: group.reduce((sum, g) => sum + g.crowd.low, 0), high: group.reduce((sum, g) => sum + g.crowd.high, 0),
    })
    left = left.filter((g) => !group.includes(g))
  }
  return clusters
}

export function makeBrief(gatherings: Gathering[], date: string, timeZone: string): Brief {
  const { from, to } = eveningOf(date, timeZone)
  const evening = gatherings.filter((g) => isTimed(g) && end(g) > from && start(g) < to)
  const rows = evening.filter((g) => middle(g) >= MIN_PEOPLE).sort((a, b) => end(a) - end(b) || middle(b) - middle(a))
  return {
    from, to, rows,
    biggest: rows.reduce<Gathering | undefined>((best, g) => (!best || middle(g) > middle(best) ? g : best), undefined),
    clusters: findClusters(rows.filter((g) => middle(g) >= MIN_TOGETHER), from, to),
    noHours: gatherings.filter((g) => !isTimed(g) && middle(g) >= MIN_PEOPLE && g.start.startsWith(date)),
    small: evening.length - rows.length,
  }
}
