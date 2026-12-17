<script setup lang="ts">
import { computed } from 'vue'
import type { Gathering } from '../../pipeline/src/model.ts'
import type { Messages } from './i18n.ts'
import { clock, crowdAt, distance, isGone, isTimed, number, presence, type Lang } from './lib.ts'

const props = defineProps<{ gathering: Gathering; time: number; metres: number | null; biggest?: boolean; lang: Lang; t: Messages; timeZone: string }>()
defineEmits<{ select: [] }>()

const g = computed(() => props.gathering)
const share = computed(() => presence(g.value, props.time))
/** People there now, or the expected peak when nobody is there at this time. */
const crowd = computed(() => (share.value > 0 ? crowdAt(g.value, props.time) : g.value.crowd))
const movement = computed(() => (share.value === 0 || share.value === 1 ? '' : props.time < Date.parse(g.value.start) ? props.t.arriving : props.t.leaving))
/** The hour that matters: when a crowd leaves, or when one that is not there yet begins. */
const hour = computed(() => {
  if (!isTimed(g.value)) return null
  const ahead = share.value === 0 && !isGone(g.value, props.time)
  return {
    text: clock(ahead ? g.value.start : g.value.end, props.lang, props.timeZone),
    label: ahead ? props.t.beginning : g.value.timeQuality === 'end_assumed' ? props.t.assumedShort : props.t.ending,
  }
})
</script>

<template>
  <li class="border-b border-mist last:border-0">
    <button
      type="button" :data-id="g.id" class="flex w-full gap-3 px-4 py-2.5 text-left -outline-offset-2"
      :class="biggest ? 'bg-signal' : 'hover:bg-mist'" @click="$emit('select')"
    >
      <span v-if="hour" class="w-[4.75rem] shrink-0 tabular-nums">
        <span class="block text-xl leading-6 font-extrabold whitespace-nowrap">{{ hour.text }}</span>
        <span class="block text-sm" :class="{ 'text-slate': !biggest }">{{ hour.label }}</span>
      </span>
      <span class="min-w-0 flex-1">
        <span class="sr-only">{{ t.categories[g.category] }}. </span>
        <span class="line-clamp-2 leading-snug font-bold">{{ g.title }}</span>
        <span class="block truncate" :class="{ 'text-slate': !biggest }"><template v-if="metres !== null">{{ distance(metres, lang) }}, </template>{{ g.venue.name }}</span>
        <span class="block tabular-nums">{{ t.range(number(crowd.low, lang), number(crowd.high, lang)) }}</span>
        <span v-if="movement" class="mt-1 inline-block rounded px-1.5 font-semibold" :class="biggest ? 'bg-white' : 'bg-signal'">{{ movement }}</span>
      </span>
    </button>
  </li>
</template>
