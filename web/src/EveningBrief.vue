<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { addDays } from '../../pipeline/src/normalise/time.ts'
import type { Gathering, LivelyArea, Meta } from '../../pipeline/src/model.ts'
import { makeBrief } from './brief.ts'
import FlagIcon from './FlagIcon.vue'
import { useShare } from './share.ts'
import type { Messages } from './i18n.ts'
import { clock, dateTime, dayLabel, LEAVE_MS, livelyBetween, number, type Lang } from './lib.ts'

const props = defineProps<{ meta: Meta; date: string; dates: string[]; load: (date: string) => Promise<Gathering[]>; lively: LivelyArea[]; stale: boolean; lang: Lang; t: Messages }>()
defineEmits<{ close: []; date: [date: string]; open: [gathering: Gathering] }>()

const gatherings = shallowRef<Gathering[]>([])
const state = ref<'loading' | 'ready' | 'failed'>('loading')
const { copied, share } = useShare()
const heading = useTemplateRef<HTMLHeadingElement>('heading')
const zone = computed(() => props.meta.territory.timezone)
const brief = computed(() => makeBrief(gatherings.value, props.date, zone.value))
const busyAreas = computed(() => livelyBetween(props.lively, brief.value.from, brief.value.to))
const day = computed(() => dayLabel(props.date, '', props.lang).full)
const hour = (at: number | string) => clock(new Date(at).toISOString(), props.lang, zone.value)
const crowd = (c: { low: number; high: number }) => props.t.range(number(c.low, props.lang), number(c.high, props.lang))
const town = (g: Gathering) => props.meta.territory.communes[g.venue.insee] ?? ''

const sources = computed(() => [...new Set([
  ...props.meta.attribution.map((a) => a.name),
  ...brief.value.rows.flatMap((g) => g.sources.map((x) => x.name)).filter((name) => !name.startsWith('DATAtourisme')),
])].join(', '))

let request = 0
async function read() {
  const mine = ++request
  state.value = 'loading'
  try {
    const next = addDays(props.date, 1)
    const lists = await Promise.all([props.date, next].filter((d) => props.meta.days.some((x) => x.date === d)).map(props.load))
    if (mine !== request) return
    gatherings.value = lists.flat()
    state.value = 'ready'
  } catch {
    if (mine === request) state.value = 'failed'
  }
}
watch(() => props.date, read, { immediate: true })
onMounted(() => heading.value?.focus())

const print = () => window.print()
</script>

<template>
  <main class="brief h-full overflow-y-auto bg-white">
    <div class="mx-auto max-w-3xl px-4 pb-10 sm:px-6">
      <div class="flex flex-wrap items-center gap-x-2 border-b border-mist py-2 print:hidden">
        <button type="button" class="-ml-3 min-h-11 rounded-full px-3 font-semibold text-sea hover:bg-mist" @click="$emit('close')">{{ t.seeMap }}</button>
        <span class="flex-1" />
        <button type="button" class="min-h-11 rounded-full px-3 font-semibold text-sea hover:bg-mist" @click="share"><span aria-live="polite">{{ copied ? t.copied : t.share }}</span></button>
        <button type="button" class="-mr-3 min-h-11 rounded-full px-3 font-semibold text-sea hover:bg-mist" @click="print">{{ t.print }}</button>
      </div>

      <h1 ref="heading" tabindex="-1" class="mt-5 text-3xl leading-tight font-extrabold text-balance outline-none">{{ t.briefTitle(day) }}</h1>
      <p class="mt-1 text-slate">{{ t.briefScope(hour(brief.from), hour(brief.to)) }}</p>
      <label class="mt-3 flex items-center gap-3 print:hidden">{{ t.otherEvening }}
        <select :value="date" class="min-h-11 rounded-lg border border-slate/50 bg-white px-3" @change="$emit('date', ($event.target as HTMLSelectElement).value)">
          <option v-for="d in dates" :key="d" :value="d">{{ dayLabel(d, '', lang).full }}</option>
        </select>
      </label>
      <p v-if="stale" role="alert" class="mt-4 bg-signal px-3 py-2 font-semibold">{{ t.stale(dateTime(meta.generatedAt, lang, zone)) }}</p>

      <div v-if="state === 'failed'" role="alert" class="mt-6">
        <p>{{ t.failed }}</p>
        <button type="button" class="mt-3 min-h-11 rounded-md bg-sea px-4 font-semibold text-white" @click="read">{{ t.retry }}</button>
      </div>

      <template v-else-if="state === 'ready'">
        <p v-if="!brief.rows.length" class="mt-6 text-lg">{{ t.quietEvening }}</p>
        <section v-if="brief.biggest" class="mt-6 rounded-lg bg-sea px-4 py-4 text-white print:border-2 print:border-ink print:bg-white print:text-ink">
          <h2 class="font-semibold">{{ t.biggest }}</h2>
          <p class="mt-1 text-2xl leading-tight font-bold">{{ brief.biggest.title }}</p>
          <p class="mt-1">{{ brief.biggest.venue.name }}, {{ town(brief.biggest) }}. {{ crowd(brief.biggest.crowd) }}.</p>
          <p class="mt-1 font-semibold">{{ t.leavingBetween(hour(brief.biggest.end), hour(Date.parse(brief.biggest.end) + LEAVE_MS)) }}<template v-if="brief.biggest.timeQuality === 'end_assumed'"> ({{ t.assumedEnd.toLowerCase() }})</template></p>
        </section>

        <section v-if="brief.clusters.length" class="mt-7">
          <h2 class="text-xl font-bold">{{ t.together }}</h2>
          <ul class="mt-2 space-y-3">
            <li v-for="c in brief.clusters" :key="c.from + (c.gatherings[0]?.id ?? '')" class="break-inside-avoid">
              <p class="font-semibold">{{ c.gatherings[0] ? town(c.gatherings[0]) : '' }}, {{ hour(c.from) }} {{ t.to }} {{ hour(c.to) }}. {{ t.inTotal(crowd(c)) }}</p>
              <p>{{ c.gatherings.map((g) => `${g.title} (${g.venue.name})`).join(' ; ') }}</p>
            </li>
          </ul>
        </section>

        <section v-if="brief.rows.length" class="mt-7">
          <h2 class="text-xl font-bold">{{ t.exits }}</h2>
          <ol class="mt-2">
            <li v-for="g in brief.rows" :key="g.id" class="break-inside-avoid border-t border-slate/30">
              <button type="button" class="grid w-full grid-cols-[4.5rem_1fr] gap-x-3 py-3 text-left hover:bg-mist sm:grid-cols-[5rem_1fr_auto] print:py-1.5" @click="$emit('open', g)">
                <span class="text-lg leading-snug font-bold tabular-nums">{{ hour(g.end) }}<span v-if="g.timeQuality === 'end_assumed'" class="block text-sm font-normal text-slate">{{ t.assumed }}</span></span>
                <span class="min-w-0">
                  <span class="flex gap-2 leading-snug font-semibold"><FlagIcon :category="g.category" :size="20" /><span><span class="sr-only">{{ t.categories[g.category] }}. </span>{{ g.title }}</span></span>
                  <span class="block text-slate">{{ g.venue.name }}, {{ town(g) }}. {{ t.startsAt(hour(g.start)) }}</span>
                </span>
                <span class="col-start-2 font-semibold tabular-nums sm:col-start-3 sm:text-right">{{ crowd(g.crowd) }}<span v-if="g.crowd.confidence === 'low'" class="block text-sm font-normal text-slate">{{ t.confidence.low }}</span></span>
              </button>
            </li>
          </ol>
          <p v-if="brief.small" class="border-t border-slate/30 pt-3 text-slate">{{ t.alsoSmall(brief.small) }}</p>
        </section>

        <section v-if="busyAreas.length" class="mt-7 break-inside-avoid">
          <h2 class="text-xl font-bold">{{ t.livelyTitle }}</h2>
          <p class="text-slate">{{ t.livelyHelp }}</p>
          <p v-for="l in busyAreas" :key="l.area.properties.id" class="mt-1">{{ l.area.properties.name[lang] }}, {{ t.livelyFrom(hour(l.from), hour(l.until)) }}.<template v-if="l.match">{{ ` ${t.afterMatch(l.match)}` }}.</template></p>
        </section>

        <section v-if="brief.noHours.length" class="mt-7 break-inside-avoid">
          <h2 class="text-xl font-bold">{{ t.allDay }}</h2>
          <p v-for="g in brief.noHours" :key="g.id" class="mt-1">{{ g.title }}, {{ g.venue.name }}, {{ town(g) }}. {{ crowd(g.crowd) }}.</p>
        </section>

        <section class="mt-7 break-inside-avoid border-t border-slate/30 pt-3 text-slate">
          <p>{{ t.briefLimits }}</p>
          <p class="mt-1">{{ t.updated(dateTime(meta.generatedAt, lang, zone)) }}. {{ t.sources }}{{ lang === 'fr' ? ' ' : '' }}: {{ sources }}.</p>
        </section>
      </template>
    </div>
  </main>
</template>
