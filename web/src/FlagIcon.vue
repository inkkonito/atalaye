<script setup lang="ts">
import { useId } from 'vue'
import type { Category } from '../../pipeline/src/model.ts'
import { FLAGS } from './flags.ts'

defineProps<{ category: Category; size?: number }>()
const clip = useId()
</script>

<template>
  <svg viewBox="-1 -1 26 26" :width="size ?? 24" :height="size ?? 24" aria-hidden="true" class="shrink-0">
    <defs><clipPath :id="clip"><circle cx="12" cy="12" r="12" /></clipPath></defs>
    <!-- Constant markup from flags.ts, never event text. -->
    <g :clip-path="`url(#${clip})`" v-html="FLAGS[category]" />
    <circle cx="12" cy="12" r="12" fill="none" stroke="#0c2440" stroke-width="1.2" />
  </svg>
</template>
