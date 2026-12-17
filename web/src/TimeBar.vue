<script setup lang="ts">
import { computed } from 'vue'
import { zonedIso } from '../../pipeline/src/normalise/time.ts'
import type { Gathering, Meta } from '../../pipeline/src/model.ts'
import type { Messages } from './i18n.ts'
import { clock, dayLabel, peopleAt, type Lang } from './lib.ts'

const props = defineProps<{ gatherings: Gathering[]; days: Meta['days']; day: string; today: string; time: number; live: boolean; lang: Lang; t: Messages; timeZone: string }>()
const emit = defineEmits<{ move: [time: number]; now: []; day: [date: string] }>()

const STEP = 15
const LAST = 24 * 60 - STEP
const TICKS = [6, 12, 18]
const pad = (n: number) => String(n).padStart(2, '0')
const instant = (minutes: number) => Date.parse(zonedIso(props.day, `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`, props.timeZone))
const minutes = computed(() => {
  const [hour = 0, minute = 0] = new Intl.DateTimeFormat('en-GB', { timeZone: props.timeZone, hour: '2-digit', minute: '2-digit' }).format(props.time).split(':').map(Number)
  return hour * 60 + minute
})
/** The day as a tide: how many people are out, quarter of an hour by quarter of an hour. */
const tide = computed(() => {
  const points = Array.from({ length: LAST / STEP + 1 }, (_, i) => {
    const at = instant(i * STEP)
    return props.gatherings.reduce((sum, g) => sum + peopleAt(g, at), 0)
  })
  const top = Math.max(...points, 1)
  // Square root: a stadium must not flatten everything else.
  return `M0 100 ${points.map((n, i) => `L${((i * STEP) / LAST) * 100} ${100 - 92 * Math.sqrt(n / top)}`).join(' ')} L100 100Z`
})
const hour = (time: number) => clock(new Date(time).toISOString(), props.lang, props.timeZone)
const label = computed(() => hour(props.time))
const dayText = (date: string) => {
  const { full } = dayLabel(date, props.today, props.lang)
  return full.charAt(0).toUpperCase() + full.slice(1)
}
</script>

<template>
  <section :aria-label="t.dayAndTime" class="shrink-0 bg-sea px-4 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-white">
    <div class="flex items-center justify-between gap-3">
      <div class="relative min-w-0">
        <select
          :value="day" :aria-label="t.days" class="min-h-11 w-full appearance-none truncate bg-sea pr-7 font-bold focus-visible:outline-white"
          @change="emit('day', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="d in days" :key="d.date" :value="d.date">{{ dayText(d.date) }}</option>
        </select>
        <svg viewBox="0 0 14 14" class="pointer-events-none absolute top-1/2 right-1 size-3.5 -translate-y-1/2" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M2 4.500 7 9.500 12 4.500" /></svg>
      </div>
      <div class="flex shrink-0 items-baseline gap-3">
        <button v-if="!live && day === today" type="button" class="min-h-11 underline underline-offset-4 focus-visible:outline-white" @click="emit('now')">{{ t.backToNow }}</button>
        <span v-else-if="live">{{ t.live }}</span>
        <output class="text-2xl font-extrabold whitespace-nowrap text-signal tabular-nums">{{ label }}</output>
      </div>
    </div>
    <div class="relative mt-1">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="block h-9 w-full" aria-hidden="true"><path :d="tide" fill="#7fb0dd" /></svg>
      <input
        type="range" min="0" :max="LAST" :step="STEP" :value="minutes" :aria-label="t.time" :aria-valuetext="label" class="tide-slider"
        @input="emit('move', instant(Number(($event.target as HTMLInputElement).value)))"
      />
    </div>
    <div class="relative mt-3.5 h-5 text-sm" aria-hidden="true">
      <span v-for="h in TICKS" :key="h" class="absolute -translate-x-1/2" :style="{ left: `${(h * 6000) / LAST}%` }">{{ hour(instant(h * 60)) }}</span>
    </div>
  </section>
</template>
