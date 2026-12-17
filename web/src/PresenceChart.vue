<script setup lang="ts">
import { computed } from 'vue'
import type { Gathering } from '../../pipeline/src/model.ts'
import type { Messages } from './i18n.ts'
import { ARRIVE_MS, clock, LEAVE_MS, type Lang } from './lib.ts'

/** People arrive, stay, then leave: the same shape that the map and the slider use. */
const props = defineProps<{ gathering: Gathering; time: number; lang: Lang; t: Messages; timeZone: string }>()
const start = computed(() => Date.parse(props.gathering.start))
const end = computed(() => Date.parse(props.gathering.end))
const from = computed(() => start.value - ARRIVE_MS)
const to = computed(() => end.value + LEAVE_MS)
const at = (time: number) => (100 * (time - from.value)) / (to.value - from.value)
const now = computed(() => (props.time >= from.value && props.time <= to.value ? at(props.time) : null))
const hour = (time: number) => clock(new Date(time).toISOString(), props.lang, props.timeZone)
</script>

<template>
  <div>
    <div class="relative pt-6">
      <p v-if="now !== null" class="absolute top-0 font-semibold whitespace-nowrap" :style="{ left: `${now}%`, transform: `translateX(-${now}%)` }">{{ hour(time) }}</p>
      <div class="relative border-b-2 border-ink">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="block h-14 w-full" aria-hidden="true">
          <path :d="`M0 100 L${at(start)} 4 L${at(end)} 4 L100 100Z`" fill="#1f6fbe" />
        </svg>
        <div v-if="now !== null" class="absolute inset-y-0 w-1 -translate-x-1/2 bg-signal outline outline-ink" :style="{ left: `${now}%` }" />
      </div>
    </div>
    <div class="mt-1 flex justify-between leading-snug text-slate">
      <p>{{ hour(from) }}<br />{{ t.firstArrivals }}</p>
      <p class="text-right">{{ hour(to) }}<br />{{ t.allGone }}</p>
    </div>
  </div>
</template>
