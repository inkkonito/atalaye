<script setup lang="ts">
import { computed } from 'vue'
import type { Gathering } from '../../pipeline/src/model.ts'
import FlagIcon from './FlagIcon.vue'
import type { Messages } from './i18n.ts'
import { clock, crowdAt, distance, isTimed, number, presence, type Lang } from './lib.ts'

const props = defineProps<{ gathering: Gathering; time: number; metres: number | null; lang: Lang; t: Messages; timeZone: string }>()
defineEmits<{ select: [] }>()

const g = computed(() => props.gathering)
const share = computed(() => presence(g.value, props.time))
/** People there now, or the expected peak when nobody is there at this time. */
const crowd = computed(() => (share.value > 0 ? crowdAt(g.value, props.time) : g.value.crowd))
const movement = computed(() => (share.value === 0 || share.value === 1 ? '' : props.time < Date.parse(g.value.start) ? props.t.arriving : props.t.leaving))
</script>

<template>
  <li class="border-b border-mist">
    <button type="button" :data-id="g.id" class="flex w-full gap-3 px-4 py-3 text-left -outline-offset-2 hover:bg-mist" @click="$emit('select')">
      <FlagIcon :category="g.category" class="mt-0.5" />
      <span class="min-w-0 flex-1">
        <span class="sr-only">{{ t.categories[g.category] }}. </span>
        <span class="line-clamp-2 leading-snug font-semibold">{{ g.title }}</span>
        <span class="block truncate text-slate"><template v-if="metres !== null">{{ distance(metres, lang) }}, </template>{{ g.venue.name }}</span>
        <span v-if="isTimed(g)" class="block tabular-nums">{{ clock(g.start, lang, timeZone) }} {{ t.to }} {{ clock(g.end, lang, timeZone) }}</span>
        <span v-if="movement" class="mt-1 inline-block rounded bg-signal px-1.5 font-semibold">{{ movement }}</span>
      </span>
      <span class="shrink-0 text-right leading-snug font-semibold tabular-nums">{{ number(crowd.low, lang) }}<br />{{ t.to }} {{ number(crowd.high, lang) }}<span class="block text-sm font-normal text-slate">{{ t.people }}</span></span>
    </button>
  </li>
</template>
