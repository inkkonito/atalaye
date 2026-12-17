import { z } from 'zod'
import { Outline, type Gathering, type LivelyFile } from '../model.ts'
import { occurrence } from '../normalise/time.ts'
import { Hours, IsoDate, WEEKDAYS, weekdayOf } from '../normalise/weekday.ts'

/** data/lively.yaml */
export const LivelyConfig = z.strictObject({
  evenings: z.array(z.enum(WEEKDAYS)), hours: Hours, also: z.array(IsoDate), never: z.array(IsoDate),
  match: z.object({ people: z.number(), hours: z.number().positive() }),
  areas: z.array(z.object({ id: z.string(), name: z.object({ fr: z.string(), en: z.string() }), insee: z.string(), lat: z.number(), lng: z.number() })),
})
export type LivelyConfig = z.infer<typeof LivelyConfig>

/** data/lively.geojson: the outlines, from OpenStreetMap. */
export const LivelyOutlines = z.object({
  type: z.literal('FeatureCollection'), licence: z.string(), fetchedAt: z.iso.datetime(),
  features: z.array(z.object({
    type: z.literal('Feature'), properties: z.object({ id: z.string(), bars: z.number().int() }),
    geometry: z.object({ type: z.literal('MultiPolygon'), coordinates: Outline }),
  })),
})
export type LivelyOutlines = z.infer<typeof LivelyOutlines>

type Match = Pick<Gathering, 'title' | 'category' | 'end' | 'timeQuality'> & { crowd: { low: number; high: number }; venue: { insee: string } }

/** When each area is often busy: some evenings, and after a large match in the same town. */
export function livelyAreas(config: LivelyConfig, outlines: LivelyOutlines, dates: string[], gatherings: Match[], timeZone: string): LivelyFile {
  const evenings = dates
    .filter((d) => !config.never.includes(d) && (config.evenings.includes(weekdayOf(d)) || config.also.includes(d)))
    .map((d) => occurrence(d, config.hours.from, config.hours.to, 0, timeZone))
    .map(({ start, end }) => ({ start, end, match: null }))
  const matches = gatherings.filter((g) => g.category === 'sport' && g.timeQuality !== 'date_only' && (g.crowd.low + g.crowd.high) / 2 >= config.match.people)
  return {
    type: 'FeatureCollection', licence: outlines.licence,
    features: config.areas.map(({ id, name, insee }) => {
      const feature = outlines.features.find((f) => f.properties.id === id)
      if (!feature) throw new Error(`lively.yaml: "${id}" has no outline. Run npm run lively.`)
      const after = matches.filter((m) => m.venue.insee === insee)
        .map((m) => ({ start: m.end, end: new Date(Date.parse(m.end) + config.match.hours * 3_600_000).toISOString(), match: m.title }))
      return { type: 'Feature' as const, properties: { id, name, windows: [...after, ...evenings] }, geometry: feature.geometry }
    }),
  }
}
