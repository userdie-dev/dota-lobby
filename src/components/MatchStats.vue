<template>
  <section class="stats" aria-label="Сводка">
    <div class="panel stat"><p class="eyebrow">ТРЕНИРОВКИ</p><strong>{{ summary.practice_matches }}</strong><p>уникальных матчей</p></div>
    <div class="panel stat"><p class="eyebrow">ПОБЕДЫ / ПОРАЖЕНИЯ</p><strong>{{ summary.wins }} <span>/</span> {{ summary.losses }}</strong><p>неизвестно: {{ summary.unknown }}</p></div>
    <div class="panel stat">
      <p class="eyebrow">ВИНРЕЙТ{{ partial ? ' · ПРОМЕЖУТОЧНЫЙ' : '' }}</p>
      <strong v-if="summary.winrate_percent != null">{{ summary.winrate_percent.toFixed(2).replace('.', ',') }}%</strong>
      <strong v-else class="empty-rate">Нет матчей с известным исходом</strong>
      <p>учитываются только известные исходы</p>
    </div>
  </section>
</template>
<script setup lang="ts">
import type {Summary} from '../types';
defineProps<{summary: Summary; partial: boolean}>();
</script>
