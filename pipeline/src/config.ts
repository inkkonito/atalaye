import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'
import { LivelyConfig, LivelyOutlines } from './lively/lively.ts'
import { Markets } from './markets/markets.ts'
import { ZoneFile } from './zones/zones.ts'

const Range = z.tuple([z.number(), z.number()])
const Rule = z.object({ share: Range.optional(), default: Range, hours: z.number().positive() })
export const RULES = ['seated', 'standing', 'sport', 'exhibition', 'market', 'festival', 'parade', 'fair', 'small', 'unknown'] as const
export type RuleName = (typeof RULES)[number]
const Estimation = z.object({ rules: z.record(z.enum(RULES), Rule), hiddenBelow: z.number() })
export type Estimation = z.infer<typeof Estimation>

const Venue = z.object({
  id: z.string(), name: z.string(), insee: z.string(), match: z.array(z.string()).min(1),
  capacity: z.number().int().positive(), seating: z.enum(['seated', 'standing']),
  lat: z.number().optional(), lng: z.number().optional(), source: z.url(),
})
export type Venue = z.infer<typeof Venue>

const Fixtures = z.array(z.object({
  venue: z.string(), home: z.string(), source: z.url(),
  matches: z.array(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), against: z.string(), time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  })),
}))
export type Fixtures = z.infer<typeof Fixtures>

const Territory = z.object({
  id: z.string(), name: z.object({ fr: z.string(), en: z.string() }), departement: z.string(),
  communes: z.record(z.string(), z.string()),
  map: z.object({ center: Range, zoom: z.number() }), timezone: z.string(),
})
export type Territory = z.infer<typeof Territory>

export const loadZones = async (root: string) => ZoneFile.parse(JSON.parse(await readFile(path.join(root, 'data/zones.geojson'), 'utf8')))

export const loadLively = async (root: string) => LivelyOutlines.parse(JSON.parse(await readFile(path.join(root, 'data/lively.geojson'), 'utf8')))

export async function loadConfig(root: string) {
  const read = async (file: string): Promise<unknown> => parse(await readFile(path.join(root, file), 'utf8'))
  return {
    territory: Territory.parse(await read('territories/pays-basque.yaml')),
    estimation: Estimation.parse(await read('data/estimation.yaml')),
    venues: z.array(Venue).parse(await read('data/venues.yaml')),
    fixtures: Fixtures.parse(await read('data/fixtures.yaml')),
    markets: Markets.parse(await read('data/markets.yaml')),
    lively: LivelyConfig.parse(await read('data/lively.yaml')),
  }
}
