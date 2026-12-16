/** "2026-12-19" + "20:30" in Europe/Paris becomes "2026-12-19T20:30:00+01:00". */
export function zonedIso(date: string, time: string, timeZone: string): string {
  const asUtc = new Date(`${date}T${time}:00Z`)
  const offsetAt = (at: Date) => {
    const name = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
      .formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
    const offset = name.replace('GMT', '')
    return offset === '' ? '+00:00' : offset
  }
  // The offset depends on the instant, which depends on the offset: two passes settle it.
  const first = offsetAt(asUtc)
  const offset = offsetAt(new Date(`${date}T${time}:00${first}`))
  return `${date}T${time}:00${offset}`
}

export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/** Local day and hour of an instant, as "2026-12-19" and "20:30". */
export function localParts(at: Date, timeZone: string): { date: string; time: string } {
  const [date = '', time = ''] = new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(at).split(' ')
  return { date, time }
}

/** Start and end of one occurrence. No end: assume `hours`. End before start: it finishes after midnight. */
export function occurrence(date: string, startTime: string | null, endTime: string | null, hours: number, timeZone: string) {
  if (!startTime) return { start: zonedIso(date, '00:00', timeZone), end: zonedIso(date, '23:59', timeZone), timeQuality: 'date_only' as const }
  const start = zonedIso(date, startTime, timeZone)
  if (endTime && endTime !== startTime) {
    return { start, end: zonedIso(endTime > startTime ? date : addDays(date, 1), endTime, timeZone), timeQuality: 'exact' as const }
  }
  const end = localParts(new Date(Date.parse(start) + hours * 3_600_000), timeZone)
  return { start, end: zonedIso(end.date, end.time, timeZone), timeQuality: 'end_assumed' as const }
}
