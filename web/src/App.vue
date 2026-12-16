<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { Category, DayFile, Gathering, Meta } from '../../pipeline/src/model.ts'
import { CATEGORIES_LIST } from './categories.ts'
import FlagIcon from './FlagIcon.vue'
import GatheringCard from './GatheringCard.vue'
import { messages } from './i18n.ts'
import { clock, dateTime, dayLabel, hasEnded, isOn, isTimed, localDate, middle, number, type Lang } from './lib.ts'

const GatheringMap = defineAsyncComponent(() => import('./GatheringMap.vue'))
const STALE_MS = 36 * 3_600_000

const query = new URLSearchParams(location.search)
const lang = ref<Lang>(query.get('lang') === 'en' ? 'en' : 'fr')
const t = computed(() => messages[lang.value])
const meta = shallowRef<Meta>()
const day = ref('')
const all = shallowRef<Gathering[]>([])
const selectedId = ref<string | null>(null)
const category = ref<Category | null>(null)
const withSmall = ref(false)
const failed = ref(false)
const mapFailed = ref(false)
const infoOpen = ref(false)
const now = ref(Date.now())
const sheet = useTemplateRef<HTMLElement>('sheet')

const zone = computed(() => meta.value?.territory.timezone ?? 'Europe/Paris')
const today = computed(() => localDate(new Date(now.value), zone.value))
const days = computed(() => meta.value?.days.filter((d) => d.date >= today.value) ?? [])
const stale = computed(() => !!meta.value && now.value - Date.parse(meta.value.generatedAt) > STALE_MS)

const isSmall = (g: Gathering) => middle(g) < (meta.value?.hiddenBelow ?? 50)
const bySize = computed(() => [...all.value].sort((a, b) =>
  Number(hasEnded(a, now.value)) - Number(hasEnded(b, now.value)) || middle(b) - middle(a) || a.start.localeCompare(b.start)))
const sized = computed(() => bySize.value.filter((g) => withSmall.value || !isSmall(g)))
const visible = computed(() => sized.value.filter((g) => !category.value || g.category === category.value))
const timed = computed(() => visible.value.filter(isTimed))
const untimed = computed(() => visible.value.filter((g) => !isTimed(g)))
const smallCount = computed(() => all.value.filter(isSmall).length)
const present = computed(() => CATEGORIES_LIST.filter((c) => sized.value.some((g) => g.category === c)))
const selected = computed(() => all.value.find((g) => g.id === selectedId.value))
const neighbours = computed(() => {
  const s = selected.value
  return s ? visible.value.filter((g) => g.id !== s.id && Math.abs(g.venue.lat - s.venue.lat) < 2e-4 && Math.abs(g.venue.lng - s.venue.lng) < 3e-4) : []
})

async function getJson<T>(file: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`)
  if (!response.ok) throw new Error(`${file}: ${response.status}`)
  return response.json() as Promise<T> // our own file, validated by the pipeline before it is written
}

let request = 0
async function loadDay(date: string) {
  const mine = ++request
  try {
    const file = await getJson<DayFile>(`${date}.geojson`)
    if (mine !== request) return // a later tap already asked for another day
    all.value = file.features.map((f) => f.properties)
    failed.value = false
  } catch {
    if (mine === request) { all.value = []; failed.value = true }
  }
}
async function start() {
  failed.value = false
  try {
    meta.value = await getJson<Meta>('meta.json')
    const asked = query.get('jour')
    day.value = days.value.find((d) => d.date === asked)?.date ?? days.value[0]?.date ?? ''
    if (!day.value) return
    await loadDay(day.value)
    const event = query.get('e')
    if (all.value.some((g) => g.id === event)) selectedId.value = event
  } catch {
    failed.value = true
  }
}
async function chooseDay(date: string) {
  day.value = date
  selectedId.value = null
  category.value = null
  await loadDay(date)
}
let opener: HTMLElement | null = null
async function select(id: string | null) {
  if (id && !selectedId.value) opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  selectedId.value = id
  infoOpen.value = false
  await nextTick()
  if (id) sheet.value?.scrollTo({ top: 0 })
  else if (opener?.dataset['id']) sheet.value?.querySelector<HTMLElement>(`[data-id="${opener.dataset['id']}"]`)?.focus()
}

watch([lang, day, selectedId], () => {
  document.documentElement.lang = lang.value
  const q = new URLSearchParams()
  if (lang.value === 'en') q.set('lang', 'en')
  if (day.value && day.value !== today.value) q.set('jour', day.value)
  if (selectedId.value) q.set('e', selectedId.value)
  history.replaceState(null, '', q.size ? `?${q}` : location.pathname)
})
const timer = setInterval(() => { now.value = Date.now() }, 60_000)
const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') void select(null) }
onMounted(() => { void start(); addEventListener('keydown', onKey) })
onBeforeUnmount(() => { clearInterval(timer); removeEventListener('keydown', onKey) })
</script>

<template>
  <div class="flex h-full flex-col md:flex-row-reverse">
    <main class="relative min-h-0 flex-1">
      <GatheringMap
        v-if="meta && !mapFailed" :gatherings="timed" :selected-id="selectedId" :center="meta.territory.center" :zoom="meta.territory.zoom"
        :now="now" :label="t.mapLabel" @select="select" @failed="mapFailed = true"
      />
      <p v-if="mapFailed" role="status" class="p-6">{{ t.mapFailed }}</p>
    </main>

    <div class="flex h-[58dvh] flex-col bg-foam md:h-full md:w-[400px]">
      <header class="bg-sea px-4 pt-3 pb-3 text-white">
        <div class="flex items-center justify-between gap-2">
          <h1 class="text-xl font-extrabold">Atalaye</h1>
          <div class="flex">
            <button type="button" class="min-h-11 rounded-full px-3 hover:bg-white/15 focus-visible:outline-white" :aria-expanded="infoOpen" @click="infoOpen = !infoOpen">{{ t.info }}</button>
            <button type="button" class="-mr-3 min-h-11 rounded-full px-3 hover:bg-white/15 focus-visible:outline-white" :lang="lang === 'fr' ? 'en' : 'fr'" @click="lang = lang === 'fr' ? 'en' : 'fr'">{{ t.otherLang }}</button>
          </div>
        </div>
        <p class="hidden md:block">{{ t.tagline }}</p>
        <nav v-if="days.length" :aria-label="t.days" class="mt-1 grid grid-cols-8 gap-0.5 md:mt-3">
          <button
            v-for="d in days" :key="d.date" type="button" :aria-label="`${dayLabel(d.date, today, lang).full}, ${t.shown(d.shown)}`"
            :aria-current="d.date === day ? 'date' : undefined" class="min-h-12 rounded-md text-sm leading-tight focus-visible:outline-white"
            :class="d.date === day ? 'bg-signal font-bold text-ink' : 'hover:bg-white/15'" @click="chooseDay(d.date)"
          ><span class="block">{{ dayLabel(d.date, today, lang).name }}</span><span class="block text-lg tabular-nums">{{ dayLabel(d.date, today, lang).number }}</span></button>
        </nav>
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
          <p><a href="https://geoservices.ign.fr/planign" target="_blank" rel="noopener noreferrer" class="text-sea underline underline-offset-4">Plan IGN</a>, IGN.</p>
          <button type="button" class="min-h-11 font-semibold text-sea" @click="infoOpen = false">{{ t.close }}</button>
        </section>

        <GatheringCard
          v-else-if="selected" :gathering="selected" :neighbours="neighbours" :day="dayLabel(day, today, lang).full" :now="now" :lang="lang" :t="t" :time-zone="zone"
          @close="select(null)" @select="select"
        />

        <div v-else-if="failed" role="alert" class="p-5">
          <p>{{ t.failed }}</p>
          <button type="button" class="mt-3 min-h-11 rounded-md bg-sea px-4 font-semibold text-white" @click="start">{{ t.retry }}</button>
        </div>

        <template v-else-if="meta">
          <div class="flex flex-wrap items-center justify-between gap-x-4 px-4 pt-3">
            <h2 class="text-lg font-bold" aria-live="polite">{{ t.shown(visible.length) }}</h2>
            <label v-if="smallCount" class="flex min-h-11 items-center gap-2"><input v-model="withSmall" type="checkbox" class="size-5 accent-sea" />{{ t.small(smallCount) }}</label>
          </div>
          <div v-if="present.length > 1" role="group" :aria-label="t.legend" class="flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none]">
            <button
              type="button" :aria-pressed="!category" class="min-h-11 shrink-0 rounded-full border px-4"
              :class="category ? 'border-slate/40 bg-white' : 'border-sea bg-sea text-white'" @click="category = null"
            >{{ t.all }}</button>
            <button
              v-for="c in present" :key="c" type="button" :aria-pressed="category === c" class="flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-1 pr-4 pl-2"
              :class="category === c ? 'border-sea bg-sea text-white' : 'border-slate/40 bg-white'" @click="category = category === c ? null : c"
            ><FlagIcon :category="c" />{{ t.categories[c] }}</button>
          </div>

          <p v-if="!visible.length" class="px-4 py-3">{{ category ? t.emptyFilter : t.empty }}</p>
          <template v-for="group in [timed, untimed]" :key="group === untimed ? 'untimed' : 'timed'">
            <div v-if="group === untimed && untimed.length" class="px-4 pt-5 pb-1">
              <h3 class="font-bold">{{ t.allDay }}</h3>
              <p class="text-slate">{{ t.allDayHelp }}</p>
            </div>
            <ul v-if="group.length">
              <li v-for="g in group" :key="g.id" class="border-b border-mist">
                <button type="button" :data-id="g.id" class="flex w-full gap-3 px-4 py-3 text-left hover:bg-mist -outline-offset-2" :class="{ 'text-slate': hasEnded(g, now) }" @click="select(g.id)">
                  <FlagIcon :category="g.category" class="mt-0.5" :class="{ 'opacity-50': hasEnded(g, now) }" />
                  <span class="min-w-0 flex-1">
                    <span class="sr-only">{{ t.categories[g.category] }}. </span>
                    <span class="line-clamp-2 leading-snug font-semibold">{{ g.title }}</span>
                    <span class="block truncate text-slate">{{ g.venue.name }}</span>
                    <span v-if="isTimed(g)" class="block">
                      <span v-if="isOn(g, now)" class="mr-1 rounded bg-signal px-1.5 font-semibold">{{ t.now }}</span>
                      <span v-if="hasEnded(g, now)" class="mr-1">{{ t.over }}</span>
                      <span class="tabular-nums">{{ clock(g.start, lang, zone) }} {{ t.to }} {{ clock(g.end, lang, zone) }}</span>
                    </span>
                  </span>
                  <span class="shrink-0 text-right leading-snug font-semibold tabular-nums">{{ number(g.crowd.low, lang) }}<br />{{ t.to }} {{ number(g.crowd.high, lang) }}<span class="block text-sm font-normal text-slate">{{ t.people }}</span></span>
                </button>
              </li>
            </ul>
          </template>
          <p class="px-4 py-4 text-slate">{{ t.updated(dateTime(meta.generatedAt, lang, zone)) }}. {{ t.sources }}{{ lang === 'fr' ? '\u00a0' : '' }}: {{ meta.attribution.map((a) => a.name).join(', ') }}, IGN.</p>
        </template>
      </div>
    </div>
  </div>
</template>
