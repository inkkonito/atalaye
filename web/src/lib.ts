import { roundCrowd } from '../../pipeline/src/estimate/round.ts'
import type { Gathering } from '../../pipeline/src/model.ts'

export type Lang = 'fr' | 'en'
const LOCALE: Record<Lang, string> = { fr: 'fr-FR', en: 'en-GB' }

export const middle = (g: Gathering) => (g.crowd.low + g.crowd.high) / 2
export const isTimed = (g: Gathering) => g.timeQuality !== 'date_only'

export const number = (n: number, lang: Lang) => n.toLocaleString(LOCALE[lang])

export function clock(iso: string, lang: Lang, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const [hour = '', minute = ''] = parts.split(':')
  return lang === 'fr' ? `${Number(hour)} h${minute === '00' ? '' : ` ${minute}`}` : `${hour}:${minute}`
}

/** Today's date in the territory, whatever the time zone of the device. */
export const localDate = (at: Date, timeZone: string) => new Intl.DateTimeFormat('sv-SE', { timeZone }).format(at)

export function dayLabel(date: string, today: string, lang: Lang): { name: string; number: string; full: string } {
  const at = new Date(`${date}T12:00:00Z`)
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: 'UTC', ...options }).format(at)
  return {
    name: date === today ? (lang === 'fr' ? 'auj.' : 'today') : format({ weekday: 'short' }),
    number: format({ day: 'numeric' }),
    full: format({ weekday: 'long', day: 'numeric', month: 'long' }),
  }
}

export const dateTime = (iso: string, lang: Lang, timeZone: string) =>
  new Intl.DateTimeFormat(LOCALE[lang], { timeZone, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

/** People arrive over the 45 minutes before the start and leave over the 30 minutes after the end. */
const ARRIVE_MS = 45 * 60_000
export const LEAVE_MS = 30 * 60_000

/** Share of the peak crowd present at an instant, from 0 to 1. Events without hours are never counted. */
export function presence(g: Gathering, at: number): number {
  if (!isTimed(g)) return 0
  const start = Date.parse(g.start), end = Date.parse(g.end)
  if (at < start) return Math.max(0, 1 - (start - at) / ARRIVE_MS)
  if (at > end) return Math.max(0, 1 - (at - end) / LEAVE_MS)
  return 1
}
export const isGone = (g: Gathering, at: number) => isTimed(g) && at >= Date.parse(g.end) + LEAVE_MS
export const peopleAt = (g: Gathering, at: number) => middle(g) * presence(g, at)
/** The crowd range at an instant, rounded like the peak range. */
export function crowdAt(g: Gathering, at: number): { low: number; high: number } {
  const share = presence(g, at)
  return share === 1 ? g.crowd : { low: roundCrowd(g.crowd.low * share), high: Math.max(10, roundCrowd(g.crowd.high * share)) }
}

/** Circle radius in pixels at zoom 12: grows smoothly between the display bands. */
export function radiusFor(people: number): number {
  const stops = [[10, 10], [50, 15], [100, 20], [500, 31], [1500, 43], [5000, 56], [15000, 68]] as const
  const n = Math.min(Math.max(people, 10), 15000)
  const i = Math.max(1, stops.findIndex(([at]) => n <= at))
  const [from = stops[0], to = stops[1]] = [stops[i - 1], stops[i]]
  return from[1] + ((to[1] - from[1]) * Math.log(n / from[0])) / Math.log(to[0] / from[0])
}

export type Place = { lat: number; lng: number; label: string }
export function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180
  return Math.hypot((b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), (b.lat - a.lat) * rad) * 6_371_000
}
export const distance = (m: number, lang: Lang) =>
  m < 1000 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : `${(m / 1000).toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 })} km`
