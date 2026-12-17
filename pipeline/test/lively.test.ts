import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadConfig, loadLively } from '../src/config.ts'
import { clusters } from '../src/lively/clusters.ts'
import { livelyAreas } from '../src/lively/lively.ts'
import { marketHours } from '../src/markets/markets.ts'
import { eachDay } from '../src/normalise/period.ts'

const TZ = 'Europe/Paris'
const root = path.resolve(import.meta.dirname, '../..')
const { lively, markets } = await loadConfig(root)
const outlines = await loadLively(root)
const days = (start: string, end: string) => [...eachDay({ start, end })]
const match = {
  title: 'Aviron Bayonnais – Stade Toulousain', category: 'sport', timeQuality: 'end_assumed', end: '2027-01-02T23:00:00+01:00', venue: { insee: '64102' },
  crowd: { low: 6800, high: 13000, confidence: 'medium', method: 'capacity', reasons: [{ fr: 'x', en: 'x' }] },
} as const
const windowsOf = (id: string, dates: string[], matches: Parameters<typeof livelyAreas>[3] = []) =>
  livelyAreas(lively, outlines, dates, matches, TZ).features.find((f) => f.properties.id === id)?.properties.windows

describe('lively areas', () => {
  it('only Friday and Saturday evenings, until 2 in the morning', () => {
    expect(windowsOf('petit-bayonne', days('2026-12-14', '2026-12-20'))).toEqual([
      { start: '2026-12-18T20:00:00+01:00', end: '2026-12-19T02:00:00+01:00', match: null },
      { start: '2026-12-19T20:00:00+01:00', end: '2026-12-20T02:00:00+01:00', match: null },
    ])
  })
  it('adds New Year’s Eve and leaves out Christmas', () => {
    expect(windowsOf('petit-bayonne', ['2026-12-25', '2026-12-31'])?.map((w) => w.start)).toEqual(['2026-12-31T20:00:00+01:00'])
  })
  it('after a large match, in the same town only', () => {
    expect(windowsOf('petit-bayonne', [], [match])).toEqual([{ start: match.end, end: '2027-01-03T01:00:00.000Z', match: match.title }])
    expect(windowsOf('halles-biarritz', [], [match])).toEqual([])
  })
  it('not after a small match, a concert, or a match without a kick-off time', () => {
    const small = { ...match, crowd: { ...match.crowd, low: 550, high: 1000 } }
    expect(windowsOf('petit-bayonne', [], [small, { ...match, category: 'concert' }, { ...match, timeQuality: 'date_only' }])).toEqual([])
  })
  it('groups neighbours and leaves out isolated bars', () => {
    const street = Array.from({ length: 6 }, (_, i) => ({ lat: 43.49, lng: -1.473 + i * 0.0003 }))
    expect(clusters([...street, { lat: 43.48, lng: -1.5 }], 80).map((c) => c.length)).toEqual([6])
  })
})

describe('markets', () => {
  const hours = (title: string, date: string) => {
    const market = markets.find((m) => m.title === title)
    if (!market) throw new Error(title)
    return marketHours(market, date).map((h) => `${h.from}-${h.to}`)
  }
  it.each([
    ['Marché de Noël franco-allemand', '2026-12-18', ['10:30-21:00']],
    ['Marché de Noël franco-allemand', '2026-12-21', []],
    ['Marché Saint-Martin', '2026-12-23', ['09:00-13:00']],
    ['Marché Saint-Martin', '2026-12-21', []],
    ['Marché couvert', '2026-12-18', ['08:00-14:00', '16:00-21:00']],
    ['Halles de Bayonne (provisoires)', '2026-12-24', ['07:30-19:00']],
    ['Halles de Bayonne (provisoires)', '2026-12-19', []],
    ['Marché Saint-Charles', '2026-12-25', []],
  ])('%s on %s', (title, date, expected) => expect(hours(title, date)).toEqual(expected))
})
