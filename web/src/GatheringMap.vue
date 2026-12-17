<script setup lang="ts">
import { Map as MapLibre, NavigationControl, setWorkerUrl, type GeoJSONSource, type LineLayerSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { FeatureCollection } from 'geojson'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { Gathering, LivelyArea } from '../../pipeline/src/model.ts'
import type { Messages } from './i18n.ts'
import { boundsOf, circle, crowdAt, middle, number, peopleAt, presence, shade, type Lang, type Place } from './lib.ts'

const props = defineProps<{
  gatherings: Gathering[]; selectedId: string | null; center: [number, number]; zoom: number; time: number; lang: Lang; t: Messages
  around: Place | null; radius: number; lively: LivelyArea[]
}>()
const emit = defineEmits<{ select: [id: string | null]; point: [at: { lat: number; lng: number }]; failed: [] }>()

const STYLE = 'https://data.geopf.fr/annexes/ressources/vectorTiles/styles/PLAN.IGN/gris.json'
/** Source layer of the towns and districts in the IGN map. */
const PLACE_NAMES = 'toponyme_localite_ponc'
const REPEATED = 'toponyme localite importance 2 capitale'
const FONT = "700 14px 'Atkinson Hyperlegible Next Variable', system-ui, sans-serif"
const SHADES = { 1: '#4f93d4', 2: '#1f6fbe', 3: '#0b3a66' }
/** Areas with many bars. Not a blue: it says nothing about how many people are there. */
const LIVELY = '#7b3f98'
/** Half the size of the dashed circle used when no open data gives the outline of a place. */
const UNKNOWN_M = 75
/** On the whole coast a hall is a few pixels wide: a finger needs more. */
const FINGER_PX = 14
const box = useTemplateRef<HTMLDivElement>('box')
let map: MapLibre | undefined
let ready = false
/** On a phone the credits take the whole width: they fold behind their button after a moment, and the legend comes in. */
const CREDITS_MS = 5000
const legend = ref(true)
let credits: ReturnType<typeof setTimeout> | undefined
/** Layer of the IGN style that draws the sea, rivers and lakes: grey, almost like the land. */
const WATER = 'hydro surfacique'

const dashed = computed(() => props.gatherings.some((g) => !g.venue.zone && presence(g, props.time) > 0))
const outlineOf = (g: Gathering) => g.venue.zone ?? circle(g.venue, UNKNOWN_M)
/** Only the crowds present at the chosen time, plus the selected one, the largest first so that small ones stay on top. */
const shown = () => props.gatherings
  .filter((g) => presence(g, props.time) > 0 || g.id === props.selectedId)
  .sort((a, b) => peopleAt(b, props.time) - peopleAt(a, props.time))
const outlines = (): FeatureCollection => ({
  type: 'FeatureCollection',
  features: shown().map((g) => {
    const absent = presence(g, props.time) === 0
    return {
      type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: outlineOf(g) },
      properties: { id: g.id, absent, colour: SHADES[shade(absent ? middle(g) : peopleAt(g, props.time))], known: !!g.venue.zone, selected: g.id === props.selectedId },
    }
  }),
})
/** The crowd in figures, pointing at the top of the place. */
const labels = (target: MapLibre): FeatureCollection => ({
  type: 'FeatureCollection',
  features: shown().map((g) => {
    const absent = presence(g, props.time) === 0
    const { low, high } = absent ? g.crowd : crowdAt(g, props.time)
    const people = absent ? middle(g) : peopleAt(g, props.time)
    const [west, , east, north] = boundsOf(outlineOf(g))
    return {
      type: 'Feature', geometry: { type: 'Point', coordinates: [(west + east) / 2, north] },
      properties: { id: g.id, order: g.id === props.selectedId ? -1e6 : -people, image: labelImage(target, `${number(low, props.lang)} ${props.t.to} ${number(high, props.lang)}`, shade(people) === 3) },
    }
  }),
})
const area = (): FeatureCollection => ({
  type: 'FeatureCollection',
  features: props.around ? [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: circle(props.around, props.radius) } }] : [],
})

const livelyShapes = (): FeatureCollection => ({
  type: 'FeatureCollection',
  features: props.lively.map(({ geometry }) => ({ type: 'Feature', properties: {}, geometry })),
})
const livelyLabels = (target: MapLibre): FeatureCollection => ({
  type: 'FeatureCollection',
  features: props.lively.map(({ geometry }) => {
    const [west, south, east, north] = boundsOf(geometry.coordinates)
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [(west + east) / 2, (south + north) / 2] }, properties: { image: livelyImage(target, props.t.livelyShort) } }
  }),
})
/** Plain text without a box, so that it does not look like a crowd. */
function livelyImage(target: MapLibre, text: string): string {
  const name = `lively ${text}`
  if (target.hasImage(name)) return name
  const [ratio, height] = [2, 20]
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) return ''
  context.font = FONT
  const width = Math.ceil(context.measureText(text).width) + 6
  canvas.width = width * ratio
  canvas.height = height * ratio
  context.scale(ratio, ratio)
  context.font = FONT
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.strokeStyle = '#fff'
  context.lineWidth = 4
  context.strokeText(text, 3, height / 2)
  context.fillStyle = LIVELY
  context.fillText(text, 3, height / 2)
  target.addImage(name, context.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio })
  return name
}

/** Labels are drawn here, in the app's own font: the background map only has its own. */
function labelImage(target: MapLibre, text: string, dark: boolean): string {
  const name = `label ${dark} ${text}`
  if (target.hasImage(name)) return name
  const [ratio, pad, height, point] = [2, 7, 24, 6]
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) return ''
  context.font = FONT
  const width = Math.ceil(context.measureText(text).width) + 2 * pad
  canvas.width = (width + 4) * ratio
  canvas.height = (height + point + 4) * ratio
  context.scale(ratio, ratio)
  context.translate(2, 2)
  context.beginPath()
  context.roundRect(0, 0, width, height, 6)
  context.moveTo(width / 2 - point, height)
  context.lineTo(width / 2, height + point)
  context.lineTo(width / 2 + point, height)
  context.strokeStyle = dark ? '#fff' : SHADES[3]
  context.lineWidth = 2
  context.stroke()
  context.fillStyle = dark ? SHADES[3] : '#fff'
  context.fill()
  context.fillStyle = dark ? '#fff' : '#0c2440'
  context.font = FONT
  context.textBaseline = 'middle'
  context.fillText(text, pad, height / 2 + 1)
  target.addImage(name, context.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio })
  return name
}
const refresh = () => {
  if (!ready || !map) return
  map.getSource<GeoJSONSource>('outlines')?.setData(outlines())
  map.getSource<GeoJSONSource>('labels')?.setData(labels(map))
  map.getSource<GeoJSONSource>('area')?.setData(area())
  map.getSource<GeoJSONSource>('lively')?.setData(livelyShapes())
  map.getSource<GeoJSONSource>('lively-labels')?.setData(livelyLabels(map))
}

function idAt(target: MapLibre, { x, y }: { x: number; y: number }): string | undefined {
  const near: [[number, number], [number, number]] = [[x - FINGER_PX, y - FINGER_PX], [x + FINGER_PX, y + FINGER_PX]]
  const hit = target.queryRenderedFeatures([x, y], { layers: ['label'] })[0] ?? target.queryRenderedFeatures([x, y], { layers: ['outline'] })[0]
    ?? target.queryRenderedFeatures(near, { layers: ['outline', 'outline-edge', 'outline-dashed'] })[0]
  const id: unknown = hit?.properties['id']
  return typeof id === 'string' ? id : undefined
}

onMounted(() => {
  if (!box.value) return
  setWorkerUrl(workerUrl)
  const desktop = window.matchMedia('(min-width: 768px)').matches
  try {
    map = new MapLibre({
      container: box.value, style: STYLE, center: props.center, zoom: desktop ? props.zoom : props.zoom - 0.9,
      minZoom: 9, maxZoom: 18, dragRotate: false, pitchWithRotate: false,
      attributionControl: { compact: true, customAttribution: ['© IGN', 'DATAtourisme', '© OpenStreetMap'] },
    })
  } catch {
    emit('failed') // no WebGL: the list still works
    return
  }
  const current = map
  if (!desktop) {
    legend.value = false
    credits = setTimeout(() => {
      const open = box.value?.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show')
      open?.classList.remove('maplibregl-compact-show')
      open?.removeAttribute('open')
      legend.value = true
    }, CREDITS_MS)
  }
  current.touchZoomRotate.disableRotation()
  if (desktop) current.addControl(new NavigationControl({ showCompass: false }), 'top-right')
  current.once('error', () => { if (!ready) emit('failed') })
  current.on('load', async () => {
    if (current.getLayer(WATER)) current.setPaintProperty(WATER, 'fill-color', '#b9d0e0')
    await document.fonts.load(FONT).catch(() => undefined) // without it, labels use the system font
    const layers = current.getStyle().layers
    // Town names move around our labels instead of disappearing behind them.
    for (const layer of layers) {
      if (layer.type !== 'symbol' || layer['source-layer'] !== PLACE_NAMES || !layer.layout?.['icon-image']) continue
      // This layer repeats the names of "importance 2", usually hidden behind them.
      if (layer.id === REPEATED) { current.setLayoutProperty(layer.id, 'visibility', 'none'); continue }
      current.setLayoutProperty(layer.id, 'text-variable-anchor', ['bottom-left', 'top-left', 'top', 'top-right', 'bottom-right', 'left', 'right'])
      current.setLayoutProperty(layer.id, 'text-radial-offset', 0.6)
      current.setLayoutProperty(layer.id, 'icon-optional', true)
    }
    // Above the buildings, below the names.
    const names = layers.slice(layers.findLastIndex((l) => l.type === 'fill' || l.type === 'line') + 1).find((l) => l.type === 'symbol')?.id
    current.addSource('area', { type: 'geojson', data: area() })
    current.addLayer({ id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': '#f6c700', 'fill-opacity': 0.12 } }, names)
    current.addLayer({ id: 'area-edge', type: 'line', source: 'area', paint: { 'line-color': '#0c2440', 'line-width': 2, 'line-dasharray': [2, 2] } }, names)
    current.addSource('lively', { type: 'geojson', data: livelyShapes() })
    current.addLayer({ id: 'lively', type: 'fill', source: 'lively', paint: { 'fill-color': LIVELY, 'fill-opacity': 0.28 } }, names)
    current.addSource('outlines', { type: 'geojson', data: outlines() })
    current.addLayer({
      id: 'outline', type: 'fill', source: 'outlines',
      paint: { 'fill-color': ['get', 'colour'], 'fill-opacity': ['case', ['get', 'absent'], 0, ['get', 'known'], 0.8, 0.25] },
    }, names)
    current.addLayer({ id: 'outline-selected', type: 'line', source: 'outlines', filter: ['get', 'selected'], layout: { 'line-join': 'round' }, paint: { 'line-color': '#f6c700', 'line-width': 8 } }, names)
    const edge = { 'line-color': ['get', 'colour'], 'line-width': 3 } satisfies LineLayerSpecification['paint']
    current.addLayer({ id: 'outline-edge', type: 'line', source: 'outlines', filter: ['get', 'known'], layout: { 'line-join': 'round' }, paint: edge }, names)
    current.addLayer({ id: 'outline-dashed', type: 'line', source: 'outlines', filter: ['!', ['get', 'known']], paint: { ...edge, 'line-dasharray': [2, 1.3] } }, names)
    // Under the crowd labels, which take the place first.
    current.addSource('lively-labels', { type: 'geojson', data: livelyLabels(current) })
    current.addLayer({ id: 'lively-label', type: 'symbol', source: 'lively-labels', layout: { 'icon-image': ['get', 'image'], 'icon-padding': 0 } })
    current.addSource('labels', { type: 'geojson', data: labels(current) })
    current.addLayer({
      id: 'label', type: 'symbol', source: 'labels',
      // Where labels would overlap, the larger crowd keeps its own. The others appear when zooming in.
      layout: { 'icon-image': ['get', 'image'], 'icon-anchor': 'bottom', 'icon-offset': [0, -1], 'icon-padding': 0, 'symbol-sort-key': ['get', 'order'] },
    })
    ready = true
    refresh()
    if (props.around) showArea()
    else centreOn(props.selectedId) // opened from a shared link
  })
  current.on('click', (event) => {
    if (!ready) return
    const id = idAt(current, event.point)
    if (id) emit('select', id)
    else if (props.selectedId) emit('select', null)
    else emit('point', { lat: event.lngLat.lat, lng: event.lngLat.lng })
  })
  current.on('mousemove', (event) => {
    if (ready) current.getCanvas().style.cursor = idAt(current, event.point) ? 'pointer' : ''
  })
})

watch(() => [props.gatherings, props.selectedId, props.time, props.around, props.radius, props.lang, props.lively], refresh)
function centreOn(id: string | null) {
  const g = props.gatherings.find((x) => x.id === id)
  // Close enough to see the shape of the place and the streets around it.
  if (g) map?.fitBounds(boundsOf(outlineOf(g)), { padding: { top: 110, bottom: 40, left: 60, right: 60 }, maxZoom: 15.2 })
}
watch(() => props.selectedId, centreOn)
function showArea() {
  if (!props.around) return
  map?.fitBounds(boundsOf(circle(props.around, props.radius)), { padding: { top: 72, bottom: 24, left: 24, right: 24 } })
}
watch(() => [props.around, props.radius], showArea)
onBeforeUnmount(() => { clearTimeout(credits); map?.remove() })
</script>

<template>
  <div class="relative h-full w-full">
    <div ref="box" role="region" :aria-label="t.mapLabel" class="h-full w-full" />
    <p v-if="legend" class="pointer-events-none absolute bottom-2.5 left-2 rounded-md bg-white/95 px-2 py-0.5 text-sm">{{ t.darker }}<span v-if="dashed"><br />{{ t.dashed }}</span><span v-if="lively.length"><br />{{ t.livelyLegend }}</span></p>
  </div>
</template>
