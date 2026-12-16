import { describe, expect, it } from 'vitest'
import type { Gathering } from '../../pipeline/src/model.ts'
import { eveningDate, makeBrief } from './brief.ts'

const TZ = 'Europe/Paris'
const make = (id: string, from: string, to: string, low: number, high: number, lng = -1.557, over: Partial<Gathering> = {}): Gathering => ({
  id, title: id, category: 'show', venue: { name: id, lat: 43.48, lng, insee: '64122' }, start: `2026-12-${from}:00+01:00`, end: `2026-12-${to}:00+01:00`,
  timeQuality: 'exact', crowd: { low, high, confidence: 'medium', method: 'capacity', reasons: [{ fr: 'x', en: 'x' }] }, status: 'scheduled', sources: [], ...over,
})
const match = make('match', '19T16:35', '19T18:35', 6800, 13000, -1.4794)
const theatre = make('theatre', '19T20:30', '19T22:30', 700, 1200)
const casino = make('casino', '19T19:00', '19T21:00', 350, 650, -1.559)
const party = make('party', '19T23:00', '20T03:00', 100, 500, -1.48)

describe('makeBrief', () => {
  const brief = makeBrief([party, theatre, make('morning', '19T08:00', '19T13:00', 100, 600), match, casino, make('visit', '19T18:00', '19T19:00', 10, 40),
    make('fair', '19T00:00', '19T23:59', 100, 600, -1.5, { timeQuality: 'date_only' })], '2026-12-19', TZ)
  it('lists the evening in the order crowds leave, past midnight too', () => expect(brief.rows.map((g) => g.id)).toEqual(['match', 'casino', 'theatre', 'party']))
  it('names the biggest crowd', () => expect(brief.biggest?.id).toBe('match'))
  it('counts small events and keeps events without hours apart', () => expect([brief.small, brief.noHours.map((g) => g.id)]).toEqual([1, ['fair']]))
  it('finds crowds close together, only while both are there', () => {
    expect(brief.clusters).toHaveLength(1)
    expect(brief.clusters[0]).toMatchObject({ low: 1050, high: 1850, from: Date.parse('2026-12-19T20:30:00+01:00'), to: Date.parse('2026-12-19T21:00:00+01:00') })
    expect(brief.clusters[0]?.gatherings.map((g) => g.id)).toEqual(['theatre', 'casino'])
  })
  it('does not pair a show with the one that follows it', () => {
    expect(makeBrief([casino, make('casino2', '19T21:00', '19T23:00', 350, 650, -1.559)], '2026-12-19', TZ).clusters).toEqual([])
  })
  it('copes with an empty evening', () => expect(makeBrief([], '2026-12-19', TZ)).toMatchObject({ rows: [], clusters: [], small: 0 }))
})
it('stays on the evening in progress until 5 in the morning', () => {
  expect(eveningDate(Date.parse('2027-01-01T01:30:00+01:00'), TZ)).toBe('2026-12-31')
  expect(eveningDate(Date.parse('2027-01-01T05:00:00+01:00'), TZ)).toBe('2027-01-01')
})
