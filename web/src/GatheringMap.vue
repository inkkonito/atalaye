<script setup lang="ts">
import { Map as MapLibre, NavigationControl, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { CATEGORIES_LIST } from './categories.ts'
import type { Gathering } from '../../pipeline/src/model.ts'
import { FLAG_COLOUR, flagSvg } from './flags.ts'
import { BANDS, bandOf, hasEnded } from './lib.ts'

const props = defineProps<{
  gatherings: Gathering[]; selectedId: string | null; center: [number, number]; zoom: number; now: number; label: string
}>()
const emit = defineEmits<{ select: [id: string | null]; failed: [] }>()

const STYLE = 'https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/gris.json'
const FLAG_PX = 22
const box = useTemplateRef<HTMLDivElement>('box')
let map: MapLibre | undefined
let ready = false
/** Layer of the IGN style that draws the sea, rivers and lakes: grey, almost like the land. */
const WATER = 'hydro surfacique'

const features = () => ({
  type: 'FeatureCollection' as const,
  // Largest first, so that small circles stay on top and can be tapped.
  features: [...props.gatherings].sort((a, b) => bandOf(b) - bandOf(a)).map((g) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [g.venue.lng, g.venue.lat] },
    properties: {
      id: g.id, category: g.category, colour: FLAG_COLOUR[g.category], radius: BANDS[bandOf(g)]?.radius ?? 13, band: bandOf(g),
      sure: g.crowd.confidence !== 'low', selected: g.id === props.selectedId, over: hasEnded(g, props.now),
    },
  })),
})
const refresh = () => { if (ready) map?.getSource<GeoJSONSource>('gatherings')?.setData(features()) }

async function addFlags(target: MapLibre) {
  await Promise.all(CATEGORIES_LIST.map(async (category) => {
    const image = new Image(FLAG_PX * 2, FLAG_PX * 2)
    image.src = `data:image/svg+xml,${encodeURIComponent(flagSvg(category, FLAG_PX * 2))}`
    await image.decode()
    target.addImage(category, image, { pixelRatio: 2 })
  }))
}

onMounted(() => {
  if (!box.value) return
  setWorkerUrl(workerUrl)
  const desktop = window.matchMedia('(min-width: 768px)').matches
  try {
    map = new MapLibre({
      container: box.value, style: STYLE, center: props.center, zoom: desktop ? props.zoom : props.zoom - 0.9,
      minZoom: 9, maxZoom: 18, dragRotate: false, pitchWithRotate: false,
      attributionControl: { compact: true, customAttribution: ['© IGN', 'DATAtourisme'] },
    })
  } catch {
    emit('failed') // no WebGL: the list still works
    return
  }
  const current = map
  current.touchZoomRotate.disableRotation()
  if (desktop) current.addControl(new NavigationControl({ showCompass: false }), 'top-right')
  current.once('error', () => { if (!ready) emit('failed') })
  current.on('load', async () => {
    if (current.getLayer(WATER)) current.setPaintProperty(WATER, 'fill-color', '#b9d0e0')
    await addFlags(current)
    current.addSource('gatherings', { type: 'geojson', data: features() })
    const radius: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'],
      10, ['*', 0.6, ['get', 'radius']], 12, ['get', 'radius'], 15, ['*', 1.6, ['get', 'radius']]]
    current.addLayer({
      id: 'crowd', type: 'circle', source: 'gatherings',
      paint: {
        'circle-radius': radius,
        'circle-color': ['get', 'colour'],
        'circle-opacity': ['case', ['get', 'over'], 0.06, ['get', 'sure'], 0.34, 0.16],
        'circle-stroke-color': ['case', ['get', 'selected'], '#0c2440', ['get', 'colour']],
        'circle-stroke-width': ['case', ['get', 'selected'], 4, ['get', 'sure'], 2, 1],
        'circle-stroke-opacity': ['case', ['get', 'over'], 0.4, 1],
      },
    })
    current.addLayer({
      id: 'flag', type: 'symbol', source: 'gatherings',
      layout: { 'icon-image': ['get', 'category'], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      paint: { 'icon-opacity': ['case', ['get', 'over'], 0.45, 1] },
    })
    ready = true
    refresh()
    centreOn(props.selectedId) // opened from a shared link
  })
  current.on('click', (event) => {
    if (!ready) return
    const hit = current.queryRenderedFeatures(event.point, { layers: ['flag'] })[0] ?? current.queryRenderedFeatures(event.point, { layers: ['crowd'] })[0]
    const id: unknown = hit?.properties['id']
    emit('select', typeof id === 'string' ? id : null)
  })
  current.on('mousemove', (event) => {
    if (ready) current.getCanvas().style.cursor = current.queryRenderedFeatures(event.point, { layers: ['crowd'] }).length ? 'pointer' : ''
  })
})

watch(() => [props.gatherings, props.selectedId, props.now], refresh)
function centreOn(id: string | null) {
  const g = props.gatherings.find((x) => x.id === id)
  if (g) map?.easeTo({ center: [g.venue.lng, g.venue.lat], zoom: Math.max(map.getZoom(), 13.2) })
}
watch(() => props.selectedId, centreOn)
onBeforeUnmount(() => map?.remove())
</script>

<template>
  <div ref="box" role="region" :aria-label="label" class="h-full w-full" />
</template>
