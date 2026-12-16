import { describe, expect, it } from 'vitest'
import type { Gathering } from '../../pipeline/src/model.ts'
import { crowdAt, distance, isGone, metres, presence, radiusFor } from './lib.ts'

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
it('circles grow with the crowd and stay within bounds', () => {
  const sizes = [0, 10, 49, 50, 99, 100, 500, 4999, 5000, 15000, 90000].map(radiusFor)
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b))
  expect([sizes[0], sizes.at(-1)]).toEqual([10, 68])
})
it('measures and writes distances', () => {
  expect(metres({ lat: 43.48545, lng: -1.4794 }, { lat: 43.4818, lng: -1.53775 })).toBeGreaterThan(4600)
  expect([distance(20, 'fr'), distance(420, 'fr'), distance(1640, 'fr'), distance(1640, 'en')]).toEqual(['50 m', '400 m', '1,6 km', '1.6 km'])
})
