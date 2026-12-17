import { z } from 'zod'
import { Hours, IsoDate, WEEKDAYS, weekdayOf } from '../normalise/weekday.ts'

/** data/markets.yaml */
export const Markets = z.array(z.strictObject({
  title: z.string(), place: z.string(), insee: z.string(), lat: z.number(), lng: z.number(),
  from: IsoDate.optional(), until: IsoDate.optional(),
  hours: z.partialRecord(z.enum(WEEKDAYS), z.array(Hours)), except: z.record(IsoDate, z.array(Hours)).default({}),
  source: z.url(),
}))
export type Market = z.infer<typeof Markets>[number]

const HOLIDAYS = ['12-25', '01-01']

export function marketHours(market: Market, date: string): { from: string; to: string }[] {
  if ((market.from && date < market.from) || (market.until && date > market.until)) return []
  return market.except[date] ?? (HOLIDAYS.includes(date.slice(5)) ? [] : market.hours[weekdayOf(date)] ?? [])
}
