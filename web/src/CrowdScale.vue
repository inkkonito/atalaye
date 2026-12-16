<script setup lang="ts">
import { computed } from 'vue'
import type { Gathering } from '../../pipeline/src/model.ts'
import { number, type Lang } from './lib.ts'

/** Where the range sits between 10 and 20,000 people. The scale is logarithmic. */
const props = defineProps<{ crowd: Gathering['crowd']; lang: Lang }>()
const TICKS = [50, 500, 5000]
const [MIN, MAX] = [10, 20000]
const at = (n: number) => (100 * Math.log(Math.min(Math.max(n, MIN), MAX) / MIN)) / Math.log(MAX / MIN)
const bar = computed(() => ({ left: `${at(props.crowd.low)}%`, width: `${Math.max(at(props.crowd.high) - at(props.crowd.low), 2)}%` }))
</script>

<template>
  <div aria-hidden="true">
    <div class="relative h-3 rounded-full bg-mist">
      <div
        class="absolute inset-y-0 rounded-full" :style="bar"
        :class="crowd.confidence === 'low' ? 'border-2 border-dashed border-sea bg-sea/15' : 'bg-sea'"
      />
    </div>
    <div class="relative mt-1 h-5 text-sm text-slate tabular-nums">
      <span v-for="t in TICKS" :key="t" class="absolute -translate-x-1/2" :style="{ left: `${at(t)}%` }">{{ number(t, lang) }}</span>
    </div>
  </div>
</template>
