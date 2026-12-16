import type { Gathering } from '../../pipeline/src/model.ts'

export type Lang = 'fr' | 'en'
const LOCALE: Record<Lang, string> = { fr: 'fr-FR', en: 'en-GB' }

/** Display bands from the PRD, with the circle radius in pixels at zoom 12. */
export const BANDS = [
  { from: 0, radius: 13 }, { from: 50, radius: 16 }, { from: 100, radius: 22 },
  { from: 500, radius: 32 }, { from: 1500, radius: 44 }, { from: 5000, radius: 58 },
] as const

export const middle = (g: Gathering) => (g.crowd.low + g.crowd.high) / 2
export const bandOf = (g: Gathering) => BANDS.findLastIndex((b) => middle(g) >= b.from)
export const isTimed = (g: Gathering) => g.timeQuality !== 'date_only'
export const hasEnded = (g: Gathering, now: number) => isTimed(g) && Date.parse(g.end) <= now
export const isOn = (g: Gathering, now: number) => isTimed(g) && Date.parse(g.start) <= now && now < Date.parse(g.end)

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
