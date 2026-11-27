<template>
  <span :class="['relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-[var(--surface-100)] text-sm font-semibold text-[var(--text-color-secondary)]', large ? 'h-12 w-[72px]' : 'h-7 w-10']">
    <span>{{ heroName(heroId).slice(0, 1) }}</span>
    <img v-if="heroImage(heroId)" :src="heroImage(heroId)" :alt="heroName(heroId)" loading="lazy"
      class="absolute inset-0 h-full w-full object-cover" @error="hideBrokenImage" />
  </span>
</template>
<script setup lang="ts">
import { heroImage, heroName } from '../hero';
defineProps<{heroId?: number; large?: boolean}>();
function hideBrokenImage(event: Event) { (event.target as HTMLImageElement).hidden = true; }
</script>
<style scoped>img[hidden] { display: none; }</style>
