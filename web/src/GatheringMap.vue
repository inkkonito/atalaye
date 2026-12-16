<script setup lang="ts">
import { Map as MapLibre, NavigationControl, setWorkerUrl, type ExpressionSpecification, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { CATEGORIES_LIST } from './categories.ts'
import type { Gathering } from '../../pipeline/src/model.ts'
import { FLAG_COLOUR, flagSvg } from './flags.ts'
import { middle, peopleAt, presence, radiusFor, type Place } from './lib.ts'

const props = defineProps<{
  gatherings: Gathering[]; selectedId: string | null; center: [number, number]; zoom: number; time: number; label: string
  around: Place | null; radius: number
}>()
const emit = defineEmits<{ select: [id: string | null]; point: [at: { lat: number; lng: number }]; failed: [] }>()

const STYLE = 'https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/gris.json'
const FLAG_PX = 22
const box = useTemplateRef<HTMLDivElement>('box')
let map: MapLibre | undefined
let ready = false
/** Layer of the IGN style that draws the sea, rivers and lakes: grey, almost like the land. */
const WATER = 'hydro surfacique'

/** Only the crowds present at the chosen time, plus the selected one as an outline. */
const features = () => ({
  type: 'FeatureCollection' as const,
  features: props.gatherings
    .filter((g) => presence(g, props.time) > 0 || g.id === props.selectedId)
    // Largest first, so that small circles stay on top and can be tapped.
    .sort((a, b) => peopleAt(b, props.time) - peopleAt(a, props.time))
    .map((g) => {
      const absent = presence(g, props.time) === 0
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [g.venue.lng, g.venue.lat] },
        properties: {
          id: g.id, category: g.category, colour: FLAG_COLOUR[g.category], absent,
          radius: radiusFor(absent ? middle(g) : peopleAt(g, props.time)),
          sure: g.crowd.confidence !== 'low', selected: g.id === props.selectedId,
        },
      }
    }),
})
const area = () => {
  const { around, radius } = props
  const ring = around && Array.from({ length: 65 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI
    return [around.lng + (radius * Math.cos(angle)) / (111_320 * Math.cos((around.lat * Math.PI) / 180)), around.lat + (radius * Math.sin(angle)) / 110_574]
  })
  return { type: 'FeatureCollection' as const, features: ring ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [ring] } }] : [] }
}
const refresh = () => {
  if (!ready) return
  map?.getSource<GeoJSONSource>('gatherings')?.setData(features())
  map?.getSource<GeoJSONSource>('area')?.setData(area())
}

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
    current.addSource('area', { type: 'geojson', data: area() })
    current.addLayer({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': '#f6c700', 'fill-opacity': 0.12 } })
    current.addLayer({ id: 'area-edge', type: 'line', source: 'area', paint: { 'line-color': '#0c2440', 'line-width': 2, 'line-dasharray': [2, 2] } })
    current.addSource('gatherings', { type: 'geojson', data: features() })
    const radius: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'],
      10, ['*', 0.6, ['get', 'radius']], 12, ['get', 'radius'], 15, ['*', 1.6, ['get', 'radius']]]
    current.addLayer({
      id: 'crowd', type: 'circle', source: 'gatherings',
      paint: {
        'circle-radius': radius,
        'circle-color': ['get', 'colour'],
        'circle-opacity': ['case', ['get', 'absent'], 0, ['get', 'sure'], 0.34, 0.16],
        'circle-stroke-color': ['case', ['get', 'selected'], '#0c2440', ['get', 'colour']],
        'circle-stroke-width': ['case', ['get', 'selected'], 4, ['get', 'sure'], 2, 1],
      },
    })
    current.addLayer({
      id: 'flag', type: 'symbol', source: 'gatherings',
      layout: { 'icon-image': ['get', 'category'], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
      paint: { 'icon-opacity': ['case', ['get', 'absent'], 0.55, 1] },
    })
    ready = true
    refresh()
    if (props.around) showArea()
    else centreOn(props.selectedId) // opened from a shared link
  })
  current.on('click', (event) => {
    if (!ready) return
    const hit = current.queryRenderedFeatures(event.point, { layers: ['flag'] })[0] ?? current.queryRenderedFeatures(event.point, { layers: ['crowd'] })[0]
    const id: unknown = hit?.properties['id']
    if (typeof id === 'string') emit('select', id)
    else if (props.selectedId) emit('select', null)
    else emit('point', { lat: event.lngLat.lat, lng: event.lngLat.lng })
  })
  current.on('mousemove', (event) => {
    if (ready) current.getCanvas().style.cursor = current.queryRenderedFeatures(event.point, { layers: ['crowd'] }).length ? 'pointer' : ''
  })
})

watch(() => [props.gatherings, props.selectedId, props.time, props.around, props.radius], refresh)
function centreOn(id: string | null) {
  const g = props.gatherings.find((x) => x.id === id)
  if (g) map?.easeTo({ center: [g.venue.lng, g.venue.lat], zoom: Math.max(map.getZoom(), 13.2) })
}
watch(() => props.selectedId, centreOn)
function showArea() {
  if (!props.around) return
  const { lat, lng } = props.around
  const dLat = props.radius / 110_574, dLng = props.radius / (111_320 * Math.cos((lat * Math.PI) / 180))
  map?.fitBounds([[lng - dLng, lat - dLat], [lng + dLng, lat + dLat]], { padding: { top: 72, bottom: 24, left: 24, right: 24 } })
}
watch(() => [props.around, props.radius], showArea)
onBeforeUnmount(() => map?.remove())
</script>

<template>
  <div ref="box" role="region" :aria-label="label" class="h-full w-full" />
</template>
