import { z } from 'zod'
import { Outline } from '../model.ts'
import { mentions } from '../text.ts'

/** data/zones.geojson: what a place is called, and its outline. */
export const ZoneFile = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(z.object({
    type: z.literal('Feature'),
    properties: z.object({ venue: z.string().optional(), insee: z.string().optional(), match: z.array(z.string()) }),
    geometry: z.object({ type: z.literal('MultiPolygon'), coordinates: Outline }),
  })),
})
export type ZoneFile = z.infer<typeof ZoneFile>

/** Beyond this, the event only shares a name with the place. */
const NEAR_M = 150
const M_PER_DEGREE = 111_200
type Point = { lat: number; lng: number }

function inside({ lng, lat }: Point, ring: [number, number][]): boolean {
  let is = false
  ring.forEach(([x, y], i) => {
    const [px, py] = ring.at(i - 1) ?? [x, y]
    if (y > lat !== py > lat && lng < ((px - x) * (lat - y)) / (py - y) + x) is = !is
  })
  return is
}
/** Metres from a point to the nearest edge of an outline, 0 inside. */
export function metresToOutline(point: Point, outline: Outline): number {
  const k = Math.cos((point.lat * Math.PI) / 180)
  let best = Infinity
  for (const [ring = []] of outline) {
    if (inside(point, ring)) return 0
    const flat = ring.map(([x, y]) => [(x - point.lng) * k * M_PER_DEGREE, (y - point.lat) * M_PER_DEGREE] as const)
    flat.forEach(([x, y], i) => {
      const [px, py] = flat.at(i - 1) ?? [x, y]
      const [dx, dy] = [x - px, y - py]
      const along = Math.min(1, Math.max(0, -(px * dx + py * dy) / (dx * dx + dy * dy || 1)))
      best = Math.min(best, Math.hypot(px + along * dx, py + along * dy))
    })
  }
  return best
}

/** "6 place de la Liberté" is a building on the square, not the square. */
const withoutStreetNumbers = (address: string) => address.split(',').filter((part) => !/^\s*\d/.test(part)).join(', ')

/** The outline of an event's place, or nothing: a wrong outline is worse than none. */
export function zoneFor(place: Point & { address: string; insee: string; venueId?: string | undefined }, zones: ZoneFile): Outline | undefined {
  const { features } = zones
  if (place.venueId) return features.find((f) => f.properties.venue === place.venueId)?.geometry.coordinates
  const address = withoutStreetNumbers(place.address)
  return features
    .filter((f) => (!f.properties.insee || f.properties.insee === place.insee) && f.properties.match.some((m) => mentions(address, m)))
    .map((f) => ({ outline: f.geometry.coordinates, metres: metresToOutline(place, f.geometry.coordinates) }))
    .filter((f) => f.metres <= NEAR_M)
    .sort((a, b) => a.metres - b.metres)[0]?.outline
}
