<template>
  <ul class="m-0 list-none p-0">
    <li v-for="(player, index) in players" :key="index" class="border-b border-white/10 py-3">
      <div class="flex items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2.5">
          <HeroAvatar :heroId="player.hero_id" />
          <div class="min-w-0">
            <strong class="block truncate text-sm">{{ player.player_name || playerLabel(player) }}</strong>
            <small class="mt-1 block text-xs text-[var(--text-color-secondary)]">{{ heroName(player.hero_id) }}<template v-if="player.level != null"> · уровень {{ player.level }}</template></small>
          </div>
        </div>
        <span class="shrink-0 whitespace-nowrap text-sm">{{ player.kills ?? '—' }} / {{ player.deaths ?? '—' }} / {{ player.assists ?? '—' }}</span>
      </div>
      <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 pl-[50px] text-xs text-[var(--text-color-secondary)]">
        <span>Добыто / добито: {{ player.last_hits ?? '—' }} / {{ player.denies ?? '—' }}</span>
        <span>Золото/мин: {{ player.gold_per_min ?? '—' }}</span>
        <span>Опыт/мин: {{ player.xp_per_min ?? '—' }}</span>
        <span>Урон героям: {{ player.hero_damage ?? '—' }}</span>
      </div>
    </li>
  </ul>
</template>
<script setup lang="ts">
import HeroAvatar from './HeroAvatar.vue';
import {heroName} from '../hero';
import type {Player} from '../types';
defineProps<{players: Player[]}>();
function playerLabel(player: Player) {
  return player.account_id && player.account_id !== 4294967295 ? 'ID ' + player.account_id : 'Игрок';
}
</script>
