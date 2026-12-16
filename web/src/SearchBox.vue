<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { Gathering } from '../../pipeline/src/model.ts'
import { fold } from '../../pipeline/src/text.ts'
import type { Messages } from './i18n.ts'
import { metres, type Place } from './lib.ts'

const props = defineProps<{ center: [number, number]; gatherings: Gathering[]; t: Messages }>()
const emit = defineEmits<{ choose: [place: Place] }>()

const GEOCODER = 'https://data.geopf.fr/geocodage/search'
const REACH_M = 15_000
const text = ref('')
const addresses = ref<Place[]>([])
const message = ref('')
const open = ref(false)
let chosen = ''
let timer: ReturnType<typeof setTimeout> | undefined
let pending: AbortController | undefined

/** Venues of the day come first: the address service does not know "Gare du Midi". */
const venues = computed<Place[]>(() => {
  const q = fold(text.value)
  if (q.length < 3) return []
  const found = new Map(props.gatherings.filter((g) => fold(g.venue.name).includes(q)).map((g) => [g.venue.name, { label: g.venue.name, lat: g.venue.lat, lng: g.venue.lng }]))
  return [...found.values()].slice(0, 3)
})
const options = computed(() => [...venues.value, ...addresses.value])

type Answer = { features?: { geometry: { coordinates: [number, number] }; properties: { label?: string } }[] }
async function search(q: string) {
  pending?.abort()
  const mine = (pending = new AbortController())
  const [lng, lat] = props.center
  try {
    const response = await fetch(`${GEOCODER}?${new URLSearchParams({ q, lat: String(lat), lon: String(lng), limit: '10', index: 'address' })}`, { signal: mine.signal, referrerPolicy: 'no-referrer' })
    if (!response.ok) throw new Error(String(response.status))
    const answer = (await response.json()) as Answer
    addresses.value = (answer.features ?? [])
      .map((f) => ({ label: (f.properties.label ?? '').replace(/ \d{5} /, ', '), lng: Number(f.geometry.coordinates[0]), lat: Number(f.geometry.coordinates[1]) }))
      .filter((p) => p.label && metres(p, { lat, lng }) < REACH_M).slice(0, 5)
    message.value = options.value.length ? '' : props.t.noAddress
  } catch {
    if (!mine.signal.aborted) { addresses.value = []; message.value = props.t.searchFailed }
  }
}
watch(text, (value) => {
  clearTimeout(timer)
  if (value === chosen) return
  addresses.value = []
  message.value = ''
  open.value = true
  if (value.trim().length >= 4) timer = setTimeout(() => void search(value.trim()), 300)
})
function choose(place: Place) {
  clearTimeout(timer)
  pending?.abort()
  chosen = place.label
  text.value = place.label
  open.value = false
  message.value = ''
  emit('choose', place)
}
function submit() {
  const first = options.value[0]
  if (first) choose(first)
  else if (text.value.trim().length >= 3) void search(text.value.trim())
}
/** The position is used on this device only: it is never sent, logged or put in the address bar. */
function locate() {
  if (!('geolocation' in navigator)) { message.value = props.t.locateFailed; return }
  message.value = props.t.locating
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => { chosen = ''; text.value = ''; message.value = ''; open.value = false; emit('choose', { lat: coords.latitude, lng: coords.longitude, label: props.t.locate.toLowerCase() }) },
    () => { message.value = props.t.locateFailed },
    { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
  )
}
const onLeave = (event: FocusEvent) => {
  const to = event.relatedTarget
  // Safari gives no target when a button is pressed: leave the list open, the choice closes it.
  if (to instanceof Node && !(event.currentTarget as HTMLElement).contains(to)) open.value = false
}
function clear() { chosen = ''; text.value = ''; open.value = false }
defineExpose({ clear, close: () => { open.value = false } })
onBeforeUnmount(() => { clearTimeout(timer); pending?.abort() })
</script>

<template>
  <form role="search" class="absolute top-3 right-3 left-3 z-10 md:right-auto md:w-96" @submit.prevent="submit" @keydown.esc="open = false" @focusout="onLeave">
    <div class="flex rounded-lg border border-slate/50 bg-white">
      <input
        v-model="text" type="search" autocomplete="off" enterkeyhint="search" :aria-label="t.search" :placeholder="t.search"
        class="min-h-12 min-w-0 flex-1 rounded-l-lg px-3 text-base placeholder:text-slate" @focus="open = true"
      />
      <button type="button" class="min-h-12 rounded-r-lg border-l border-mist px-3 font-semibold text-sea hover:bg-mist" @click="locate">{{ t.locate }}</button>
    </div>
    <ul v-if="open && options.length" class="mt-1 overflow-hidden rounded-lg border border-slate/50 bg-white">
      <li v-for="p in options" :key="`${p.label}${p.lat}`">
        <button type="button" class="min-h-11 w-full px-3 py-2 text-left -outline-offset-2 hover:bg-mist" @click="choose(p)">{{ p.label }}</button>
      </li>
    </ul>
    <p v-if="message" role="status" class="mt-1 rounded-lg border border-slate/50 bg-white px-3 py-2">{{ message }}</p>
  </form>
</template>
