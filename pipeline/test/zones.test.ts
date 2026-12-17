import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { metresToOutline, ZoneFile, zoneFor } from '../src/zones/zones.ts'

/** The published file: these tests also check what is in it. */
const zones = ZoneFile.parse(JSON.parse(readFileSync('data/zones.geojson', 'utf8')))
const find = (address: string, insee: string, lat: number, lng: number, venueId?: string) => zoneFor({ address, insee, lat, lng, venueId }, zones)
const width = (zone: ReturnType<typeof find>) => {
  const x = (zone ?? []).flat(2).map(([lng]) => lng)
  return (Math.max(...x) - Math.min(...x)) * 80_700
}

describe('zoneFor', () => {
  it('finds a square by its name, however the address is written', () => {
    expect(find('Esplanade Roland Barthes', '64102', 43.48848, -1.47326)).toBeDefined()
    expect(find('Quai Chaho, Esplanade Roland Barthes', '64102', 43.4886, -1.47424)).toBeDefined()
    expect(find('Eglise Saint Martin, Rue Saint Martin', '64122', 43.47461, -1.55597)).toBeDefined()
  })
  it('takes the pitch and the stands of the stadium, not its training grounds', () => {
    const stadium = find('Stade Jean Dauger', '64102', 43.48545, -1.4794, 'jean-dauger')
    expect(width(stadium)).toBeGreaterThan(120)
    expect(width(stadium)).toBeLessThan(260)
  })
  it('gives no outline rather than a wrong one', () => {
    expect(find('Quartier Saint Charles, Rue de la Bergerie', '64122', 43.48602, -1.55158)).toBeUndefined()
    expect(find('6 Place de la Liberté', '64102', 43.49273, -1.47486)).toBeUndefined() // a building on the square
    expect(find('Esplanade Roland Barthes', '64122', 43.48848, -1.47326)).toBeUndefined() // another town
    expect(find('Esplanade Roland Barthes', '64102', 43.5, -1.46)).toBeUndefined() // over a kilometre away
    expect(find('Le Colisée', '64122', 43.48638, -1.55157, 'colisee')).toBeUndefined()
  })
})
it('measures the distance to an outline', () => {
  const square = [[[[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001], [0, 0]]]] as [number, number][][][]
  expect(metresToOutline({ lat: 0.0005, lng: 0.0005 }, square)).toBe(0)
  expect(metresToOutline({ lat: 0.0005, lng: 0.002 }, square)).toBeCloseTo(111, 0)
})
