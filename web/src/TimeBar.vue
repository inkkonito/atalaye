<script setup lang="ts">
import { computed } from 'vue'
import { zonedIso } from '../../pipeline/src/normalise/time.ts'
import type { Gathering } from '../../pipeline/src/model.ts'
import type { Messages } from './i18n.ts'
import { clock, peopleAt, type Lang } from './lib.ts'

const props = defineProps<{ gatherings: Gathering[]; day: string; time: number; live: boolean; isToday: boolean; lang: Lang; t: Messages; timeZone: string }>()
const emit = defineEmits<{ move: [time: number]; now: [] }>()

const STEP = 15
const LAST = 24 * 60 - STEP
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
const label = computed(() => clock(new Date(props.time).toISOString(), props.lang, props.timeZone))
</script>

<template>
  <div class="mt-2 flex items-end gap-3">
    <div class="relative flex-1">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="block h-8 w-full" aria-hidden="true"><path :d="tide" fill="#6fa3cf" /></svg>
      <input
        type="range" min="0" :max="LAST" :step="STEP" :value="minutes" :aria-label="t.time" :aria-valuetext="label" class="tide-slider"
        @input="emit('move', instant(Number(($event.target as HTMLInputElement).value)))"
      />
    </div>
    <div class="w-24 shrink-0 text-right">
      <output class="block text-xl leading-tight font-bold tabular-nums">{{ label }}</output>
      <button v-if="!live && isToday" type="button" class="min-h-7 text-sm underline underline-offset-4 focus-visible:outline-white" @click="emit('now')">{{ t.backToNow }}</button>
      <span v-else-if="live" class="block min-h-7 text-sm">{{ t.live }}</span>
    </div>
  </div>
</template>
