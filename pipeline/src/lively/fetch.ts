/**
 * Writes data/lively.geojson: areas with many bars close together, from OpenStreetMap.
 * Run by hand, a few times a year: npm run lively
 * When the servers are down, an answer saved earlier works too: npm run lively -- answer.json
 */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { parse } from 'yaml'
import { z } from 'zod'
import { loadConfig } from '../config.ts'
import { metresBetween } from '../dedupe/dedupe.ts'
import { hull } from '../zones/hull.ts'
import { clusters } from './clusters.ts'
import { LivelyConfig, LivelyOutlines } from './lively.ts'

/** Public mirrors. The main server, overpass-api.de, refuses scripts. */
const SERVERS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
const KINDS = ['bar', 'pub', 'nightclub']
const ROUNDS = 3
/** Bars this close belong together. An area needs at least MIN_BARS. */
const NEAR_M = 80
const MIN_BARS = 5
/** The area goes a little beyond the bars: people stand outside. */
const MARGIN_M = 25
const SAME_AREA_M = 100
const M_PER_DEGREE = 111_200

const Answer = z.object({ osm3s: z.object({ timestamp_osm_base: z.iso.datetime() }), elements: z.array(z.object({
  tags: z.object({ amenity: z.string() }),
  lat: z.number().optional(), lon: z.number().optional(), center: z.object({ lat: z.number(), lon: z.number() }).optional(),
})) })

const root = path.resolve(import.meta.dirname, '../../..')
const { territory } = await loadConfig(root)
const config = LivelyConfig.parse(parse(await readFile(path.join(root, 'data/lively.yaml'), 'utf8')))
const [lng, lat] = territory.map.center
const query = `[out:json][timeout:60];nwr["amenity"~"^(${KINDS.join('|')})$"](${lat - 0.06},${lng - 0.1},${lat + 0.06},${lng + 0.1});out center tags;`

async function read(): Promise<z.infer<typeof Answer>> {
  const saved = process.argv[2]
  if (saved) return Answer.parse(JSON.parse(await readFile(saved, 'utf8')))
  // One of the machines behind these addresses is sometimes down: asking again often works.
  for (const server of Array.from({ length: ROUNDS }, () => SERVERS).flat()) {
    try {
      const response = await fetch(server, { method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'open-data-script/1.0' }, signal: AbortSignal.timeout(80_000) })
      if (!response.ok || !response.headers.get('content-type')?.includes('json')) throw new Error(`HTTP ${response.status}, no data`)
      return Answer.parse(await response.json())
    } catch (error) {
      console.warn(`${server}: ${error instanceof Error ? error.message : String(error)}`)
      await setTimeout(10_000)
    }
  }
  throw new Error('No OpenStreetMap server answered. Try again later.')
}
const { osm3s, elements } = await read()
const bars = elements.filter((e) => KINDS.includes(e.tags.amenity)).flatMap((e) => {
  const at = e.center ?? e
  return at.lat !== undefined && at.lon !== undefined ? [{ lat: at.lat, lng: at.lon }] : []
})
const average = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length
const round = (n: number) => Math.round(n * 1e5) / 1e5
const around = (bar: { lat: number; lng: number }) => Array.from({ length: 16 }, (_, i): [number, number] => {
  const angle = (i / 8) * Math.PI
  return [round(bar.lng + (MARGIN_M * Math.cos(angle)) / (M_PER_DEGREE * Math.cos((bar.lat * Math.PI) / 180))), round(bar.lat + (MARGIN_M * Math.sin(angle)) / M_PER_DEGREE)]
})

const features = clusters(bars, NEAR_M).filter((c) => c.length >= MIN_BARS).flatMap((c): LivelyOutlines['features'] => {
  const centre = { lat: average(c.map((b) => b.lat)), lng: average(c.map((b) => b.lng)) }
  const area = config.areas.find((a) => metresBetween(a, centre) < SAME_AREA_M)
  if (!area) {
    console.warn(`${c.length} bars near ${centre.lat.toFixed(5)}, ${centre.lng.toFixed(5)}: not in lively.yaml, left out.`)
    return []
  }
  return [{ type: 'Feature', properties: { id: area.id, bars: c.length }, geometry: { type: 'MultiPolygon', coordinates: [[hull(c.flatMap(around))]] } }]
})
const missing = config.areas.filter((a) => !features.some((f) => f.properties.id === a.id))
if (missing.length) throw new Error(`No longer ${MIN_BARS} bars at: ${missing.map((a) => a.id).join(', ')}. Keeping the last file.`)

const file = LivelyOutlines.parse({ type: 'FeatureCollection', licence: '© OpenStreetMap contributors, ODbL 1.0', fetchedAt: osm3s.timestamp_osm_base, features })
await writeFile(path.join(root, 'data/lively.geojson'), `${JSON.stringify(file)}\n`)
console.table(features.map((f) => f.properties))
