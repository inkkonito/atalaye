<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { addDays, zonedIso } from '../../pipeline/src/normalise/time.ts'
import type { Category, DayFile, Gathering, LivelyArea, LivelyFile, Meta } from '../../pipeline/src/model.ts'
import { CATEGORIES_LIST } from './categories.ts'
import { eveningDate } from './brief.ts'
import EveningBrief from './EveningBrief.vue'
import FlagIcon from './FlagIcon.vue'
import GatheringCard from './GatheringCard.vue'
import GatheringRow from './GatheringRow.vue'
import { messages } from './i18n.ts'
import { clock, crowdAt, dateTime, dayLabel, isGone, isTimed, livelyBetween, localDate, metres, metresToArea, middle, number, peopleAt, presence, type Lang, type Place } from './lib.ts'
import SearchBox from './SearchBox.vue'
import TimeBar from './TimeBar.vue'

const GatheringMap = defineAsyncComponent(() => import('./GatheringMap.vue'))
const STALE_MS = 36 * 3_600_000
const COVERED_M = 9_000
const QUARTER_MS = 15 * 60_000
const SIZES = [0, 50, 100, 500, 1500]
const LARGE = 1000
const RADII = [500, 1000, 3000]

const query = new URLSearchParams(location.search)
const lang = ref<Lang>(query.get('lang') === 'en' ? 'en' : 'fr')
const t = computed(() => messages[lang.value])
const meta = shallowRef<Meta>()
const day = ref('')
const all = shallowRef<Gathering[]>([])
const livelyAreas = shallowRef<LivelyArea[]>([])
const selectedId = ref<string | null>(null)
const category = ref<Category | null>(null)
const minSize = ref(50)
const filtersOpen = ref(false)
const filterCount = computed(() => Number(!!category.value) + Number(minSize.value !== 50))
const failed = ref(false)
const mapFailed = ref(false)
const infoOpen = ref(false)
/** The evening shown as a brief, or null for the map. */
const briefDate = ref<string | null>(null)
const now = ref(Date.now())
/** The instant shown. null follows the clock. */
const chosenTime = ref<number | null>(null)
const around = shallowRef<Place | null>(null)
const radius = ref(1000)
const sheet = useTemplateRef<HTMLElement>('sheet')
const searchBox = useTemplateRef<InstanceType<typeof SearchBox>>('searchBox')

const zone = computed(() => meta.value?.territory.timezone ?? 'Europe/Paris')
const today = computed(() => localDate(new Date(now.value), zone.value))
const days = computed(() => meta.value?.days.filter((d) => d.date >= today.value) ?? [])
/** Before 5 in the morning, the evening in progress is the day before. */
const evenings = computed(() => meta.value?.days.map((d) => d.date).filter((d) => d >= eveningDate(now.value, zone.value)) ?? [])
const stale = computed(() => !!meta.value && now.value - Date.parse(meta.value.generatedAt) > STALE_MS)
const live = computed(() => chosenTime.value === null && day.value === today.value)
const time = computed(() => chosenTime.value ?? now.value)
const timeLabel = computed(() => clock(new Date(time.value).toISOString(), lang.value, zone.value))

const sized = computed(() => all.value.filter((g) => middle(g) >= minSize.value))
const visible = computed(() => sized.value.filter((g) => !category.value || g.category === category.value))
const metresTo = (g: Gathering) => (around.value ? metres(around.value, g.venue) : null)
/** The list follows "Around here"; the map keeps everything and draws the area. */
const listed = computed(() => visible.value.filter((g) => (metresTo(g) ?? 0) <= radius.value || !around.value))
const groups = computed(() => {
  const at = time.value
  const timed = listed.value.filter(isTimed)
  return {
    // The next crowd to leave first: that is what changes the streets.
    present: timed.filter((g) => presence(g, at) > 0).sort((a, b) => Date.parse(a.end) - Date.parse(b.end) || middle(b) - middle(a)),
    later: timed.filter((g) => presence(g, at) === 0 && Date.parse(g.start) > at).sort((a, b) => a.start.localeCompare(b.start) || middle(b) - middle(a)),
    allDay: listed.value.filter((g) => !isTimed(g)).sort((a, b) => middle(b) - middle(a)),
    finished: timed.filter((g) => isGone(g, at)).sort((a, b) => b.end.localeCompare(a.end)),
  }
})
/** The one crowd that stands out, if there is a large one. */
const biggest = computed(() => {
  const top = groups.value.present.reduce<Gathering | undefined>((best, g) => (!best || peopleAt(g, time.value) > peopleAt(best, time.value) ? g : best), undefined)
  return top && peopleAt(top, time.value) >= LARGE ? top.id : null
})
const total = computed(() => {
  const crowds = groups.value.present.map((g) => crowdAt(g, time.value))
  return { low: crowds.reduce((sum, c) => sum + c.low, 0), high: crowds.reduce((sum, c) => sum + c.high, 0) }
})
/** Areas with many bars, at the hours they are often busy. Never part of the totals. */
const lively = computed(() => livelyBetween(livelyAreas.value, time.value, time.value))
const livelyOnMap = computed(() => lively.value.map((l) => l.area))
const livelyListed = computed(() => { const from = around.value; return from ? lively.value.filter((l) => metresToArea(from, l.area) <= radius.value) : lively.value })
const outside = computed(() => !!around.value && !!meta.value && metres(around.value, { lng: meta.value.territory.center[0], lat: meta.value.territory.center[1] }) > COVERED_M)
const present = computed(() => CATEGORIES_LIST.filter((c) => sized.value.some((g) => g.category === c)))
const selected = computed(() => all.value.find((g) => g.id === selectedId.value))
const neighbours = computed(() => {
  const s = selected.value
  return s ? visible.value.filter((g) => g.id !== s.id && metres(g.venue, s.venue) < 25) : []
})

async function getJson<T>(file: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`)
  if (!response.ok) throw new Error(`${file}: ${response.status}`)
  return response.json() as Promise<T> // our own file, validated by the pipeline before it is written
}
const dayFile = async (date: string) => (await getJson<DayFile>(`${date}.geojson`)).features.map((f) => f.properties)

let request = 0
async function loadDay(date: string) {
  const mine = ++request
  const before = addDays(date, -1)
  try {
    const midnight = Date.parse(zonedIso(date, '00:00', zone.value))
    const [list, lastNight] = await Promise.all([dayFile(date), meta.value?.days.some((d) => d.date === before) ? dayFile(before) : []])
    if (mine !== request) return // a later tap already asked for another day
    // Parties that started the evening before and are still on, or emptying, after midnight.
    all.value = [...lastNight.filter((g) => presence(g, midnight) > 0), ...list]
    failed.value = false
  } catch {
    if (mine === request) { all.value = []; failed.value = true }
  }
}
/** Another day has no "now": open it when the most people are out. */
function busiest(date: string): number {
  const midnight = Date.parse(zonedIso(date, '00:00', zone.value))
  let best = { at: midnight + 80 * QUARTER_MS, people: 0 }
  for (let i = 0; i < 96; i++) {
    const at = midnight + i * QUARTER_MS
    const people = sized.value.reduce((sum, g) => sum + peopleAt(g, at), 0)
    if (people > best.people) best = { at, people }
  }
  return best.at
}
async function start() {
  failed.value = false
  try {
    meta.value = await getJson<Meta>('meta.json')
    // An extra: without it, the rest still works.
    livelyAreas.value = await getJson<LivelyFile>('lively.geojson').then((f) => f.features, () => [])
    const asked = query.get('jour')
    day.value = days.value.find((d) => d.date === asked)?.date ?? days.value[0]?.date ?? ''
    if (query.get('vue') === 'brief') briefDate.value = evenings.value.find((d) => d === asked) ?? evenings.value[0] ?? null
    if (!day.value) return
    await loadDay(day.value)
    const event = all.value.find((g) => g.id === query.get('e'))
    const hour = /^([01]\d|2[0-3]):[0-5]\d$/.exec(query.get('h') ?? '')?.[0]
    if (hour) chosenTime.value = Date.parse(zonedIso(day.value, hour, zone.value))
    else if (event && isTimed(event) && presence(event, time.value) === 0) chosenTime.value = Date.parse(event.start)
    else if (day.value !== today.value) chosenTime.value = busiest(day.value)
    if (event) selectedId.value = event.id
  } catch {
    failed.value = true
  }
}
async function chooseDay(date: string) {
  day.value = date
  selectedId.value = null
  category.value = null
  chosenTime.value = null
  await loadDay(date)
  if (day.value === date && date !== today.value) chosenTime.value = busiest(date)
}
const openBrief = () => { briefDate.value = day.value === today.value ? evenings.value[0] ?? day.value : day.value }
/** From the brief to the map, at the moment that event is on. */
async function openFromBrief(g: Gathering) {
  const at = Date.parse(g.start)
  const date = localDate(new Date(at), zone.value)
  briefDate.value = null
  around.value = null
  category.value = null
  // After midnight, an event from the evening before belongs to today's list.
  day.value = date < today.value ? today.value : date
  await loadDay(day.value)
  chosenTime.value = date < today.value ? null : at
  selectedId.value = g.id
}
let opener: string | undefined
async function select(id: string | null) {
  if (id && !selectedId.value) opener = document.activeElement instanceof HTMLElement ? document.activeElement.dataset['id'] : undefined
  selectedId.value = id
  infoOpen.value = false
  searchBox.value?.close()
  await nextTick()
  if (id) sheet.value?.scrollTo({ top: 0 })
  else if (opener) sheet.value?.querySelector<HTMLElement>(`[data-id="${CSS.escape(opener)}"]`)?.focus()
}
function lookAround(place: Place | null) {
  around.value = place
  selectedId.value = null
  infoOpen.value = false
  if (!place || place.label === t.value.tappedPoint) searchBox.value?.clear()
  sheet.value?.scrollTo({ top: 0 })
}

// The chosen place never goes into the address bar: it may be where the person is.
watch([lang, day, selectedId, chosenTime, briefDate], () => {
  document.documentElement.lang = lang.value
  const q = new URLSearchParams()
  if (lang.value === 'en') q.set('lang', 'en')
  if (briefDate.value) {
    q.set('vue', 'brief')
    q.set('jour', briefDate.value)
  } else if (day.value && day.value !== today.value) q.set('jour', day.value)
  if (!briefDate.value && chosenTime.value !== null) q.set('h', new Intl.DateTimeFormat('en-GB', { timeZone: zone.value, hour: '2-digit', minute: '2-digit' }).format(chosenTime.value))
  if (!briefDate.value && selectedId.value) q.set('e', selectedId.value)
  const search = q.toString().replaceAll('%3A', ':')
  history.replaceState(null, '', search ? `?${search}` : location.pathname)
})
// Left open past midnight: move on to the new day.
watch(today, (date, before) => { if (before && day.value === before && chosenTime.value === null) void chooseDay(date) })
const timer = setInterval(() => { now.value = Date.now() }, 60_000)
const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && selectedId.value) void select(null) }
onMounted(() => { void start(); addEventListener('keydown', onKey) })
onBeforeUnmount(() => { clearInterval(timer); removeEventListener('keydown', onKey) })
</script>

<template>
  <EveningBrief
    v-if="briefDate && meta" :meta="meta" :date="briefDate" :dates="evenings" :load="dayFile" :lively="livelyAreas" :stale="stale" :lang="lang" :t="t"
    @close="briefDate = null" @date="briefDate = $event" @open="openFromBrief"
  />
  <div v-else class="flex h-full flex-col md:flex-row-reverse">
    <main class="relative min-h-0 flex-1">
      <SearchBox v-if="meta" ref="searchBox" :center="meta.territory.center" :gatherings="all" :t="t" @choose="lookAround" />
      <GatheringMap
        v-if="meta && !mapFailed" :gatherings="visible" :selected-id="selectedId" :center="meta.territory.center" :zoom="meta.territory.zoom"
        :time="time" :around="around" :radius="radius" :lively="livelyOnMap" :lang="lang" :t="t" @select="select" @failed="mapFailed = true"
        @point="(at) => lookAround({ ...at, label: t.tappedPoint })"
      />
      <p v-if="mapFailed" role="status" class="p-6 pt-20">{{ t.mapFailed }}</p>
    </main>

    <div class="flex h-[60dvh] flex-col bg-foam md:h-full md:w-[400px]">
      <header class="flex shrink-0 items-center justify-between gap-2 border-b border-mist px-4">
        <h1 class="text-xl font-extrabold text-sea">Atalaye</h1>
        <div class="flex text-sea">
          <button v-if="day" type="button" class="min-h-11 rounded-full px-3 font-semibold hover:bg-mist" @click="openBrief">{{ t.brief }}</button>
          <button type="button" class="min-h-11 rounded-full px-3 hover:bg-mist" :aria-expanded="infoOpen" @click="infoOpen = !infoOpen">{{ t.info }}</button>
          <button type="button" class="-mr-3 min-h-11 rounded-full px-3 hover:bg-mist" :lang="lang === 'fr' ? 'en' : 'fr'" @click="lang = lang === 'fr' ? 'en' : 'fr'">{{ t.otherLang }}</button>
        </div>
      </header>
      <p v-if="stale && meta" role="alert" class="bg-signal px-4 py-2 font-semibold">{{ t.stale(dateTime(meta.generatedAt, lang, zone)) }}</p>

      <div ref="sheet" class="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <section v-if="infoOpen" class="space-y-3 p-5">
          <h2 class="text-xl font-bold">{{ t.info }}</h2>
          <p v-for="line in t.infoText" :key="line">{{ line }}</p>
          <p>{{ t.privacy }}</p>
          <template v-if="meta">
            <p v-for="a in meta.attribution" :key="a.url">
              <a :href="a.url" target="_blank" rel="noopener noreferrer" class="text-sea underline underline-offset-4">{{ a.name }}</a>, {{ a.licence }}. {{ t.updated(dateTime(a.updatedAt, lang, zone)) }}.
            </p>
          </template>
          <p><a href="https://geoservices.ign.fr/planign" target="_blank" rel="noopener noreferrer" class="text-sea underline underline-offset-4">Plan IGN, BD TOPO</a>, IGN, Licence Ouverte 2.0.</p>
          <button type="button" class="min-h-11 font-semibold text-sea" @click="infoOpen = false">{{ t.close }}</button>
        </section>

        <GatheringCard
          v-else-if="selected" :gathering="selected" :neighbours="neighbours" :day="dayLabel(localDate(new Date(selected.start), zone), today, lang).full"
          :time="time" :lang="lang" :t="t" :time-zone="zone" @close="select(null)" @select="select"
        />

        <div v-else-if="failed" role="alert" class="p-5">
          <p>{{ t.failed }}</p>
          <button type="button" class="mt-3 min-h-11 rounded-md bg-sea px-4 font-semibold text-white" @click="start">{{ t.retry }}</button>
        </div>

        <template v-else-if="meta">
          <section v-if="around" class="border-b border-mist px-4 pt-3 pb-4">
            <div class="flex items-start justify-between gap-3">
              <h2 class="pt-2 text-lg leading-snug font-bold">{{ t.around(around.label) }}</h2>
              <button type="button" class="-mr-2 min-h-11 shrink-0 rounded-full px-2 font-semibold text-sea hover:bg-mist" @click="lookAround(null)">{{ t.stopAround }}</button>
            </div>
            <div role="group" :aria-label="t.radius" class="mt-2 grid grid-cols-3 overflow-hidden rounded-lg border border-sea">
              <button
                v-for="r in RADII" :key="r" type="button" :aria-pressed="radius === r" class="min-h-11 font-semibold -outline-offset-4"
                :class="radius === r ? 'bg-sea text-white' : 'bg-white text-sea'" @click="radius = r"
              >{{ r < 1000 ? `${r} m` : `${r / 1000} km` }}</button>
            </div>
            <p class="mt-3 font-medium" aria-live="polite">
              <template v-if="outside">{{ t.outside }}</template>
              <template v-else-if="groups.present.length">{{ t.totalHere(timeLabel, number(total.low, lang), number(total.high, lang)) }}</template>
              <template v-else>{{ t.noExit }}</template>
            </p>
          </section>

          <div class="flex items-center justify-between gap-2 pt-2 pr-2 pl-4">
            <div>
              <h2 v-if="groups.present.length" class="text-xl leading-tight font-extrabold">{{ t.nextExits }}</h2>
              <component :is="groups.present.length ? 'p' : 'h2'" :class="groups.present.length ? 'text-slate' : 'text-xl font-extrabold'" aria-live="polite">{{ t.gatherings(groups.present.length) }} {{ t.atTime(timeLabel) }}</component>
            </div>
            <button type="button" aria-controls="filters" :aria-expanded="filtersOpen" class="min-h-11 shrink-0 rounded-full px-3 font-semibold text-sea hover:bg-mist" @click="filtersOpen = !filtersOpen">{{ t.filters }}{{ filterCount ? ` (${filterCount})` : '' }}</button>
          </div>
          <section v-if="filtersOpen" id="filters" class="border-b border-mist px-4 pt-2 pb-4">
            <label class="flex flex-wrap items-center justify-between gap-2 font-semibold">{{ t.minSize }}
              <select v-model.number="minSize" class="min-h-11 rounded-lg border border-slate/50 bg-white px-3 font-normal">
                <option v-for="n in SIZES" :key="n" :value="n">{{ n ? t.sizeFrom(number(n, lang)) : t.anySize }}</option>
              </select>
            </label>
            <div v-if="present.length > 1" role="group" :aria-label="t.legend" class="mt-3 flex flex-wrap gap-2">
              <button
                type="button" :aria-pressed="!category" class="min-h-11 rounded-full border px-4"
                :class="category ? 'border-slate/40 bg-white' : 'border-sea bg-sea text-white'" @click="category = null"
              >{{ t.all }}</button>
              <button
                v-for="c in present" :key="c" type="button" :aria-pressed="category === c" class="flex min-h-11 items-center gap-2 rounded-full border py-1 pr-4 pl-2"
                :class="category === c ? 'border-sea bg-sea text-white' : 'border-slate/40 bg-white'" @click="category = category === c ? null : c"
              ><FlagIcon :category="c" />{{ t.categories[c] }}</button>
            </div>
          </section>
          <p v-if="!groups.present.length && !outside" class="px-4 py-2">{{ around ? t.emptyAround : t.empty }}</p>
          <ul class="mt-1"><GatheringRow v-for="g in groups.present" :key="g.id" :gathering="g" :biggest="g.id === biggest" :time="time" :metres="metresTo(g)" :lang="lang" :t="t" :time-zone="zone" @select="select(g.id)" /></ul>

          <section v-if="livelyListed.length" class="px-4 pt-6 pb-1">
            <h3 class="text-lg font-bold text-dusk">{{ t.livelyTitle }}</h3>
            <p class="text-slate">{{ t.livelyHelp }}</p>
            <ul class="mt-2 space-y-2">
              <li v-for="l in livelyListed" :key="l.area.properties.id">
                <p class="font-semibold">{{ l.area.properties.name[lang] }}</p>
                <p class="text-slate">{{ t.livelyUntil(clock(new Date(l.until).toISOString(), lang, zone)) }}<template v-if="l.match">. {{ t.afterMatch(l.match) }}</template></p>
              </li>
            </ul>
          </section>

          <template v-for="section in (['later', 'allDay', 'finished'] as const)" :key="section">
            <div v-if="groups[section].length" class="px-4 pt-6 pb-1">
              <h3 class="text-lg font-bold">{{ t[section] }}</h3>
              <p v-if="section === 'allDay'" class="text-slate">{{ t.allDayHelp }}</p>
            </div>
            <ul v-if="groups[section].length"><GatheringRow v-for="g in groups[section]" :key="g.id" :gathering="g" :time="time" :metres="metresTo(g)" :lang="lang" :t="t" :time-zone="zone" @select="select(g.id)" /></ul>
          </template>

          <p class="px-4 py-5 text-slate">{{ t.updated(dateTime(meta.generatedAt, lang, zone)) }}. {{ t.sources }}{{ lang === 'fr' ? ' ' : '' }}: {{ meta.attribution.map((a) => a.name).join(', ') }}, IGN.</p>
        </template>
      </div>
      <TimeBar
        v-if="day" :gatherings="visible" :days="days" :day="day" :today="today" :time="time" :live="live" :lang="lang" :t="t" :time-zone="zone"
        @move="chosenTime = $event" @now="chosenTime = null" @day="chooseDay"
      />
    </div>
  </div>
</template>
