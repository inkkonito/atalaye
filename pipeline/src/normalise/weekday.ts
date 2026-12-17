import { z } from 'zod'

export const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type Weekday = (typeof WEEKDAYS)[number]
export const weekdayOf = (date: string): Weekday => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? 'sun'

export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
/** "08:00-14:00" becomes { from, to }. */
export const Hours = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/)
  .transform((text) => ({ from: text.slice(0, 5), to: text.slice(6) }))
