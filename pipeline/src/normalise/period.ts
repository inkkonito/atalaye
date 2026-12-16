/**
 * Parser for the CSV column `Periodes_regroupees`.
 *
 * Real format, checked on the whole Nouvelle-Aquitaine file of 16 Dec 2026:
 *   "2026-12-19<->2026-12-19"                          one range
 *   "2026-01-02<->2026-02-01|2026-03-01<->2026-03-04"  several ranges
 *   ""                                                 no period (places)
 * There is never an hour. Anything else goes to `problems`, so that a change of
 * format upstream shows up instead of being silently dropped.
 */
export type DateRange = { start: string; end: string }
export type PeriodResult = { ranges: DateRange[]; problems: string[] }

const RANGE = /^(\d{4}-\d{2}-\d{2})<->(\d{4}-\d{2}-\d{2})$/

function isRealDate(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso)
}

export function parsePeriods(raw: string): PeriodResult {
  const result: PeriodResult = { ranges: [], problems: [] }
  if (raw.trim() === '') return result
  for (const part of raw.split('|')) {
    const match = RANGE.exec(part.trim())
    const start = match?.[1]
    const end = match?.[2]
    if (!start || !end) result.problems.push(`unknown format: ${part}`)
    else if (!isRealDate(start) || !isRealDate(end)) result.problems.push(`impossible date: ${part}`)
    else if (start > end) result.problems.push(`ends before it starts: ${part}`)
    else result.ranges.push({ start, end })
  }
  return result
}

/** The part of each range that falls inside the window; ranges outside are removed. */
export function clipToWindow(ranges: DateRange[], window: DateRange): DateRange[] {
  return ranges
    .filter((r) => r.start <= window.end && r.end >= window.start)
    .map((r) => ({
      start: r.start > window.start ? r.start : window.start,
      end: r.end < window.end ? r.end : window.end,
    }))
}

export function eachDay(range: DateRange): string[] {
  const days: string[] = []
  const day = new Date(`${range.start}T00:00:00Z`)
  while (day.toISOString().slice(0, 10) <= range.end) {
    days.push(day.toISOString().slice(0, 10))
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return days
}
