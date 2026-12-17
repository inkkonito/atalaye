import { describe, expect, it } from 'vitest'
import type { Gathering } from '../../pipeline/src/model.ts'
import { crowdAt, distance, isGone, metres, presence, shade, circle, boundsOf } from './lib.ts'

const show: Gathering = {
  id: 'show-0001', title: 'Show', category: 'show', venue: { name: 'Gare du Midi', lat: 43.479, lng: -1.557, insee: '64122' },
  start: '2026-12-31T21:00:00+01:00', end: '2027-01-01T03:00:00+01:00', timeQuality: 'exact',
  crowd: { low: 700, high: 1200, confidence: 'medium', method: 'capacity', reasons: [{ fr: 'x', en: 'x' }] }, status: 'scheduled', sources: [],
}
const at = (iso: string) => Date.parse(iso)

describe('presence', () => {
  it.each([
    ['2026-12-31T20:15:00+01:00', 0], ['2026-12-31T20:37:30+01:00', 0.5], ['2026-12-31T21:00:00+01:00', 1],
    ['2027-01-01T00:30:00+01:00', 1], ['2027-01-01T03:15:00+01:00', 0.5], ['2027-01-01T03:30:00+01:00', 0],
  ])('%s: %s', (when, share) => expect(presence(show, at(when))).toBeCloseTo(share))
  it('never counts an event without hours', () => expect(presence({ ...show, timeQuality: 'date_only' }, at(show.start))).toBe(0))
  it('gives the rounded range at that moment', () => {
    expect(crowdAt(show, at('2027-01-01T03:15:00+01:00'))).toEqual({ low: 350, high: 600 })
    expect(isGone(show, at('2027-01-01T03:29:00+01:00'))).toBe(false)
    expect(isGone(show, at('2027-01-01T03:30:00+01:00'))).toBe(true)
  })
})
it('three shades of crowd', () => expect([10, 499, 500, 2999, 3000, 13000].map(shade)).toEqual([1, 1, 2, 2, 3, 3]))
it('draws a closed circle of the right size', () => {
  const outline = circle({ lat: 43.48, lng: -1.55 }, 500)
  const [west, south, east, north] = boundsOf(outline)
  expect(metres({ lat: 43.48, lng: west }, { lat: 43.48, lng: east })).toBeCloseTo(1000, -1)
  expect(metres({ lat: south, lng: -1.55 }, { lat: north, lng: -1.55 })).toBeCloseTo(1000, -1)
  expect(outline[0]?.[0]?.[0]?.[0]).toBeCloseTo(outline[0]?.[0]?.at(-1)?.[0] ?? 0)
})
it('measures and writes distances', () => {
  expect(metres({ lat: 43.48545, lng: -1.4794 }, { lat: 43.4818, lng: -1.53775 })).toBeGreaterThan(4600)
  expect([distance(20, 'fr'), distance(420, 'fr'), distance(1640, 'fr'), distance(1640, 'en')]).toEqual(['50 m', '400 m', '1,6 km', '1.6 km'])
})
