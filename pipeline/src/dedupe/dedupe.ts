import type { Gathering } from '../model.ts'
import { fold } from '../text.ts'

const MAX_METRES = 150
const SIMILAR = 0.6

export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad)
  const y = (b.lat - a.lat) * rad
  return Math.hypot(x, y) * 6_371_000
}

const words = (title: string) => new Set(fold(title).split(/[^a-z0-9]+/).filter((w) => w.length > 2))
export function similarTitles(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)]
  const shared = [...x].filter((w) => y.has(w)).length
  const smaller = Math.min(x.size, y.size)
  // "Le Noël de Saint Charles" is wholly inside "Le Noël de Saint Charles - Concours de pulls".
  return shared / (x.size + y.size - shared) >= SIMILAR || (smaller >= 3 && shared === smaller)
}

const overlap = (a: Gathering, b: Gathering) =>
  a.timeQuality === 'date_only' || b.timeQuality === 'date_only' ||
  (Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end))

const QUALITY = { exact: 2, end_assumed: 1, date_only: 0 }
const duration = (g: Gathering) => Date.parse(g.end) - Date.parse(g.start)

/** Gatherings of one day. Two sessions of the same show at different hours stay separate. */
export function dedupe(day: Gathering[]): Gathering[] {
  // Best entry first, so that it is the one kept: precise hours, then the longest, then a stable order.
  const sorted = [...day].sort((a, b) =>
    QUALITY[b.timeQuality] - QUALITY[a.timeQuality] || duration(b) - duration(a) || a.id.localeCompare(b.id))
  const kept: Gathering[] = []
  for (const g of sorted) {
    const same = kept.find((k) => metresBetween(k.venue, g.venue) <= MAX_METRES && similarTitles(k.title, g.title) && overlap(k, g))
    if (!same) { kept.push({ ...g, sources: [...g.sources] }); continue }
    for (const s of g.sources) if (!same.sources.some((x) => x.url === s.url)) same.sources.push(s)
  }
  return kept.sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
}
