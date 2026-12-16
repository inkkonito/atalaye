import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { clipToWindow, eachDay, parsePeriods } from '../src/normalise/period.ts'

/** Rows copied unchanged from the DATAtourisme Nouvelle-Aquitaine CSV of 16 December 2026. */
const rows: { uri: string; title: string; periods: string }[] = JSON.parse(
  readFileSync(new URL('./fixtures-periods.json', import.meta.url), 'utf8'),
)
const periodsOf = (title: string) => {
  const row = rows.find((r) => r.title.startsWith(title))
  if (!row) throw new Error(`No fixture for ${title}`)
  return row.periods
}

describe('parsePeriods on real rows', () => {
  it('reads a single day', () => {
    expect(parsePeriods(periodsOf('Hockey sur glace'))).toEqual({
      ranges: [{ start: '2026-12-30', end: '2026-12-30' }], problems: [],
    })
  })
  it('reads a long range across two years', () => {
    expect(parsePeriods(periodsOf('Exposition The Wildlife')).ranges).toEqual([{ start: '2026-04-01', end: '2027-04-30' }])
  })
  it('returns nothing for a place without periods', () => {
    expect(parsePeriods(periodsOf('Cognac G & C Raby'))).toEqual({ ranges: [], problems: [] })
  })
  it('keeps the valid range and reports the one that ends before it starts', () => {
    expect(parsePeriods(periodsOf('La Compagnie de Bouteville'))).toEqual({
      ranges: [{ start: '2026-04-01', end: '2026-10-31' }],
      problems: ['ends before it starts: 2026-11-02<->2026-03-31'],
    })
  })
  it('reads three ranges', () => {
    expect(parsePeriods(periodsOf('Visite Hennessy')).ranges).toEqual([
      { start: '2026-11-01', end: '2026-12-18' },
      { start: '2026-12-19', end: '2026-12-31' },
      { start: '2026-01-18', end: '2026-03-31' },
    ])
  })
})

describe('parsePeriods on invented bad input', () => {
  it.each(['2026-12-19', '2026-12-19T20:30<->2026-12-19T22:00', '19/12/2026<->19/12/2026'])('reports %s', (raw) => {
    expect(parsePeriods(raw)).toEqual({ ranges: [], problems: [`unknown format: ${raw}`] })
  })
  it('reports a date that does not exist', () => {
    expect(parsePeriods('2026-02-30<->2026-03-01').problems).toHaveLength(1)
  })
})

describe('window', () => {
  const window = { start: '2026-12-17', end: '2027-01-03' }
  it('clips a long range and includes both edges', () => {
    expect(clipToWindow([{ start: '2026-04-01', end: '2027-04-30' }], window)).toEqual([window])
    expect(clipToWindow([{ start: '2026-12-01', end: '2026-12-17' }], window)).toEqual([{ start: '2026-12-17', end: '2026-12-17' }])
    expect(clipToWindow([{ start: '2027-01-04', end: '2027-01-05' }], window)).toEqual([])
  })
  it('lists days across the new year', () => {
    expect(eachDay({ start: '2026-12-31', end: '2027-01-01' })).toEqual(['2026-12-31', '2027-01-01'])
    expect(eachDay(window)).toHaveLength(18)
  })
})
