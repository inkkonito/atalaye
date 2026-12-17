/**
 * Writes data/zones.geojson: outlines of the places of the territory, from the IGN BD TOPO database.
 * Run by hand, a few times a year, or after a change in data/zones.yaml: npm run zones
 */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'
import { loadConfig } from '../config.ts'
import { ZoneFile } from './zones.ts'

const WFS = 'https://data.geopf.fr/wfs/ows'
const PAGE = 1000
const LAYERS: Record<string, string> = { SURFACTI: 'zone_d_activite_ou_d_interet', BATIMENT: 'batiment', TERRSPOR: 'terrain_de_sport' }
/** Kinds of places where the public gathers. */
const KINDS = ['Espace public', 'Culte chrétien', 'Stade', 'Complexe sportif couvert', 'Autre équipement sportif', 'Salle de spectacle ou conférence', 'Musée', 'Centre de documentation', 'Parc de loisirs', 'Parc des expositions', 'Hippodrome']

const Entry = z.object({
  venue: z.string().optional(), insee: z.string().optional(), match: z.array(z.string()).default([]),
  ids: z.array(z.string().regex(/^(SURFACTI|BATIMENT|TERRSPOR)\d{16}$/)).min(1), hull: z.boolean().default(false),
}).refine((e) => !!e.venue !== e.match.length > 0, 'needs either venue, or insee and match')
const Answer = z.object({ features: z.array(z.object({
  properties: z.object({ cleabs: z.string(), nature: z.string().nullish(), toponyme: z.string().nullish(), fictif: z.boolean().nullish() }),
  geometry: z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(z.array(z.array(z.number()).min(2)))) }),
})) })
type Shape = z.infer<typeof Answer>['features'][number]
type Point = [number, number]

const root = path.resolve(import.meta.dirname, '../../..')
const { territory, venues } = await loadConfig(root)
/** The service has no index on identifiers: without a box it reads all of France and times out. */
const [lng, lat] = territory.map.center
const BOX = `BBOX(geometrie,${lng - 0.1},${lat - 0.06},${lng + 0.1},${lat + 0.06},'EPSG:4326')`

async function read(layer: string, filter: string): Promise<Shape[]> {
  const shapes: Shape[] = []
  for (;;) {
    const query = new URLSearchParams({
      SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', TYPENAMES: `BDTOPO_V3:${layer}`, OUTPUTFORMAT: 'application/json',
      SRSNAME: 'EPSG:4326', SORTBY: 'cleabs', COUNT: String(PAGE), STARTINDEX: String(shapes.length), CQL_FILTER: `${BOX} AND ${filter}`,
    })
    const response = await fetch(`${WFS}?${query}`, { signal: AbortSignal.timeout(60_000) })
    if (!response.ok) throw new Error(`IGN ${layer}: HTTP ${response.status}`)
    const { features } = Answer.parse(await response.json())
    shapes.push(...features)
    if (features.length < PAGE) return shapes
  }
}
/** Five decimals: about one metre. */
const round = (n: number) => Math.round(n * 1e5) / 1e5
const outline = (shape: Shape): Point[][][] => shape.geometry.coordinates.map((polygon) => polygon.map((ring) =>
  ring.map(([x = 0, y = 0]): Point => [round(x), round(y)]).filter(([x, y], i, all) => i === 0 || x !== all[i - 1]?.[0] || y !== all[i - 1]?.[1])))

/** The smallest convex outline around every point (Andrew's monotone chain). */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list: Point[]) => {
    const chain: Point[] = []
    for (const p of list) {
      for (;;) {
        const [a, b] = chain.slice(-2)
        if (!a || !b || (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break
        chain.pop()
      }
      chain.push(p)
    }
    return chain.slice(0, -1)
  }
  const ring = [...half(sorted), ...half(sorted.reverse())]
  return ring[0] ? [...ring, ring[0]] : ring
}

const entries = z.array(Entry).parse(parse(await readFile(path.join(root, 'data/zones.yaml'), 'utf8')))
for (const { venue } of entries) if (venue && !venues.some((v) => v.id === venue)) throw new Error(`zones.yaml: no venue "${venue}" in venues.yaml`)

const found = new Map<string, Shape>()
for (const [prefix, layer] of Object.entries(LAYERS)) {
  const ids = entries.flatMap((e) => e.ids).filter((id) => id.startsWith(prefix))
  for (const shape of await read(layer, `cleabs IN (${ids.map((id) => `'${id}'`).join(',')})`)) found.set(shape.properties.cleabs, shape)
}
const features: ZoneFile['features'] = entries.map(({ ids, hull: around, ...properties }) => {
  const parts = ids.map((id) => {
    const shape = found.get(id)
    if (!shape) throw new Error(`zones.yaml: ${id} no longer exists in BD TOPO`)
    return outline(shape)
  })
  return { type: 'Feature', properties, geometry: { type: 'MultiPolygon', coordinates: around ? [[hull(parts.flat(3) as Point[])]] : parts.flat() } }
})

for (const insee of Object.keys(territory.communes)) {
  const named = await read(LAYERS['SURFACTI'] ?? '', `insee_commune LIKE '%${insee}%' AND toponyme IS NOT NULL`)
  for (const shape of named) {
    const { nature, toponyme, fictif } = shape.properties
    // "fictif": IGN only knows the position, the outline is a placeholder.
    if (!toponyme || fictif || !KINDS.includes(nature ?? '')) continue
    features.push({ type: 'Feature', properties: { insee, match: [toponyme] }, geometry: { type: 'MultiPolygon', coordinates: outline(shape) } })
  }
}
const file = ZoneFile.parse({ type: 'FeatureCollection', features })
await writeFile(path.join(root, 'data/zones.geojson'), `{"type":"FeatureCollection","features":[\n${file.features.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`)
console.log(`${entries.length} places set by hand, ${features.length - entries.length} named places.`)
