<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import type { Gathering } from '../../pipeline/src/model.ts'
import CrowdScale from './CrowdScale.vue'
import FlagIcon from './FlagIcon.vue'
import { clock, crowdAt, isTimed, number, presence, type Lang } from './lib.ts'
import type { Messages } from './i18n.ts'

const props = defineProps<{ gathering: Gathering; neighbours: Gathering[]; day: string; time: number; lang: Lang; t: Messages; timeZone: string }>()
defineEmits<{ close: []; select: [id: string] }>()

const g = computed(() => props.gathering)
const hour = (iso: string) => clock(iso, props.lang, props.timeZone)
const onSite = computed(() => {
  const at = hour(new Date(props.time).toISOString())
  if (presence(g.value, props.time) > 0) {
    const { low, high } = crowdAt(g.value, props.time)
    return props.t.onSite(at, number(low, props.lang), number(high, props.lang))
  }
  return props.time < Date.parse(g.value.start) ? props.t.notYet(at) : props.t.gone(at)
})
const heading = useTemplateRef<HTMLHeadingElement>('heading')
// Screen reader and keyboard users land on the card they just opened.
const focus = () => heading.value?.focus({ preventScroll: true })
onMounted(focus)
watch(() => props.gathering.id, focus, { flush: 'post' })
</script>

<template>
  <article class="p-5 pb-8">
    <div class="flex items-center justify-between gap-3">
      <p class="flex items-center gap-2 font-medium">
        <FlagIcon :category="g.category" :size="22" />{{ t.categories[g.category] }}
      </p>
      <button type="button" class="-mr-2 min-h-11 rounded-full px-3 font-semibold text-sea hover:bg-mist" @click="$emit('close')">{{ t.close }}</button>
    </div>
    <h2 ref="heading" tabindex="-1" class="mt-1 text-2xl leading-tight font-bold text-balance outline-none">{{ g.title }}</h2>
    <p class="mt-1 text-slate">{{ g.venue.name }}</p>

    <p class="mt-4 text-lg font-semibold">
      <span class="first-letter:uppercase inline-block">{{ day }}</span><template v-if="isTimed(g)">, {{ hour(g.start) }} {{ t.to }} {{ hour(g.end) }}</template>
    </p>
    <p v-if="!isTimed(g)" class="text-slate">{{ t.allDay }}</p>
    <p v-else-if="g.timeQuality === 'end_assumed'" class="text-slate">{{ t.assumedEnd }}</p>
    <p v-if="g.status === 'full'" class="mt-2"><span class="rounded-md bg-mist px-2 py-0.5 font-semibold">{{ t.full }}</span></p>

    <section class="mt-6">
      <h3 class="text-xl font-bold tabular-nums">{{ t.between(number(g.crowd.low, lang), number(g.crowd.high, lang)) }}</h3>
      <CrowdScale class="mt-3" :crowd="g.crowd" :lang="lang" />
      <p class="text-slate">{{ t.estimated }}</p>
      <p v-if="isTimed(g)" class="mt-3 rounded-lg bg-mist px-3 py-2 font-medium">{{ onSite }}</p>
    </section>

    <section class="mt-5">
      <h3 class="font-bold">{{ t.why }}</h3>
      <p v-for="r in g.crowd.reasons" :key="r.fr" class="mt-1">{{ r[lang] }}</p>
      <p class="mt-1 font-medium">{{ t.confidence[g.crowd.confidence] }}</p>
    </section>

    <section v-if="neighbours.length" class="mt-5">
      <h3 class="font-bold">{{ t.samePlace }}</h3>
      <button
        v-for="n in neighbours" :key="n.id" type="button" class="block min-h-11 py-1 text-left text-sea underline underline-offset-4"
        @click="$emit('select', n.id)"
      >{{ n.title }}<template v-if="isTimed(n)">, {{ hour(n.start) }}</template></button>
    </section>

    <section class="mt-5">
      <h3 class="font-bold">{{ t.sources }}</h3>
      <p v-for="s in g.sources" :key="s.url">
        <a :href="s.url" target="_blank" rel="noopener noreferrer" class="inline-block min-h-8 text-sea underline underline-offset-4">{{ s.name }}</a>
      </p>
    </section>
  </article>
</template>
