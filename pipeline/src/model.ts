import { z } from 'zod'

export const CATEGORIES = ['concert', 'show', 'sport', 'festival', 'market', 'exhibition', 'conference', 'party', 'other'] as const
/** The interface is bilingual, so reasons are too. */
const Text = z.object({ fr: z.string().min(1), en: z.string().min(1) })

/** MultiPolygon coordinates: polygons, rings, then [longitude, latitude]. */
export const Outline = z.array(z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1)).min(1)
export type Outline = z.infer<typeof Outline>

export const Gathering = z.object({
  id: z.string().min(8),
  title: z.string().min(1),
  category: z.enum(CATEGORIES),
  venue: z.object({
    name: z.string().min(1),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    insee: z.string().regex(/^\d[\dAB]\d{3}$/),
    venueId: z.string().optional(),
    /** Outline of the place. Missing when no open data gives it. */
    zone: Outline.optional(),
  }),
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }),
  timeQuality: z.enum(['exact', 'end_assumed', 'date_only']),
  crowd: z.object({
    low: z.number().int().nonnegative(),
    high: z.number().int().positive(),
    confidence: z.enum(['high', 'medium', 'low']),
    method: z.enum(['stated', 'capacity', 'category_default']),
    reasons: z.array(Text).min(1),
  }).refine((c) => c.low <= c.high, 'low is above high'),
  status: z.enum(['scheduled', 'cancelled', 'postponed', 'full']),
  sources: z.array(z.object({ name: z.string(), url: z.url(), licence: z.string(), fetchedAt: z.string() })).min(1),
}).refine((g) => Date.parse(g.start) < Date.parse(g.end), 'ends before it starts')
export type Gathering = z.infer<typeof Gathering>
export type Category = Gathering['category']

export const DayFile = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(z.object({
    type: z.literal('Feature'),
    id: z.string(),
    geometry: z.object({ type: z.literal('Point'), coordinates: z.tuple([z.number(), z.number()]) }),
    properties: Gathering,
  })),
})
export type DayFile = z.infer<typeof DayFile>

/** Areas with many bars, and when they are often busy. No figure: nobody counts people there. */
export const LivelyFile = z.object({
  type: z.literal('FeatureCollection'),
  licence: z.string(),
  features: z.array(z.object({
    type: z.literal('Feature'),
    properties: z.object({
      id: z.string(), name: Text,
      /** match: the match that ends when the window starts. */
      windows: z.array(z.object({ start: z.iso.datetime({ offset: true }), end: z.iso.datetime({ offset: true }), match: z.string().nullable() })),
    }),
    geometry: z.object({ type: z.literal('MultiPolygon'), coordinates: Outline }),
  })),
})
export type LivelyFile = z.infer<typeof LivelyFile>
export type LivelyArea = LivelyFile['features'][number]

export const Meta = z.object({
  generatedAt: z.iso.datetime(),
  territory: z.object({ id: z.string(), name: Text, communes: z.record(z.string(), z.string()).default({}), center: z.tuple([z.number(), z.number()]), zoom: z.number(), timezone: z.string() }),
  hiddenBelow: z.number(),
  /** Upcoming entries in the source, at any date: used to detect a broken feed. */
  sourceEvents: z.number().int(),
  days: z.array(z.object({ date: z.string(), total: z.number(), shown: z.number() })),
  dropped: z.record(z.string(), z.number()),
  attribution: z.array(z.object({ name: z.string(), url: z.url(), licence: z.string(), updatedAt: z.string() })),
})
export type Meta = z.infer<typeof Meta>
