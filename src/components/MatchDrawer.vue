<template>
  <Drawer :visible="visible" @update:visible="emit('update:visible', $event)" position="right" header="Информация о матче" class="!w-full sm:!w-[480px]">
    <template v-if="match">
      <div class="mb-6 flex items-center gap-4">
        <HeroAvatar :heroId="match.hero_id" large />
        <div><h2 class="!mb-1 !mt-0">{{ heroName(match.hero_id) }}</h2><span class="muted">Матч {{ match.match_id }}</span></div>
      </div>
      <h3>Статистика матча</h3>
      <dl class="mb-7 grid grid-cols-2 gap-[18px]">
        <div><dt class="text-xs text-[var(--text-color-secondary)]">Дата и время</dt><dd class="ml-0 mt-1.5">{{ match.start_time == null ? '—' : format(fromUnixTime(match.start_time), 'dd.MM.yyyy HH:mm') }}</dd></div>
        <div><dt class="text-xs text-[var(--text-color-secondary)]">Длительность</dt><dd class="ml-0 mt-1.5">{{ duration(match.duration) }}</dd></div>
        <div><dt class="text-xs text-[var(--text-color-secondary)]">Результат</dt><dd class="ml-0 mt-1.5">{{ match.winner == null ? 'Неизвестно' : match.winner ? 'Победа' : 'Поражение' }}</dd></div>
        <div v-if="details?.good_guys_win != null"><dt class="text-xs text-[var(--text-color-secondary)]">Победитель</dt><dd class="ml-0 mt-1.5">{{ details.good_guys_win ? 'Radiant' : 'Dire' }}</dd></div>
      </dl>
      <h3>Игроки</h3>
      <p v-if="loading" class="muted">Загружаем состав матча…</p>
      <template v-else-if="error">
        <p class="muted">{{ error }}</p>
        <Button label="Попробовать ещё раз" severity="secondary" @click="emit('retry')" :disabled="busy || !authenticated" />
      </template>
      <p v-else-if="!details?.players.length" class="muted">Steam не вернул состав матча.</p>
      <template v-else>
        <p class="text-xs text-[var(--text-color-secondary)]">Показатели: убийства / смерти / помощь</p>
        <template v-for="group in playerGroups" :key="group.label">
          <h4 class="mb-1 mt-5 text-sm">{{ group.label }}<span v-if="group.kills !== null" class="ml-2 font-normal text-[var(--text-color-secondary)]">· убийства: {{ group.kills }}</span></h4>
          <MatchPlayerList :players="group.players" />
        </template>
      </template>
    </template>
  </Drawer>
</template>
<script setup lang="ts">
import {format, fromUnixTime} from 'date-fns';
import {computed} from 'vue';
import Drawer from 'primevue/drawer';
import Button from 'primevue/button';
import HeroAvatar from './HeroAvatar.vue';
import MatchPlayerList from './MatchPlayerList.vue';
import {duration, heroName} from '../hero';
import type {Match, MatchDetails, Player} from '../types';
const props = defineProps<{visible: boolean; match: Match | null; details: MatchDetails | null; loading: boolean; error: string; busy: boolean; authenticated: boolean}>();
const playerGroups = computed(() => {
  const players = props.details?.players ?? [];
  const groups: {label: string; players: Player[]}[] = [
    {label: 'Radiant', players: players.filter(player => player.player_slot != null && player.player_slot >= 0 && player.player_slot <= 4)},
    {label: 'Dire', players: players.filter(player => player.player_slot != null && player.player_slot >= 128 && player.player_slot <= 132)},
    {label: 'Другие игроки', players: players.filter(player => player.player_slot == null || (player.player_slot > 4 && player.player_slot < 128) || player.player_slot > 132)}
  ];
  return groups.filter(group => group.players.length).map(group => ({
    ...group,
    kills: group.players.every(player => player.kills != null) ? group.players.reduce((total, player) => total + (player.kills ?? 0), 0) : null
  }));
});
const emit = defineEmits<{(event: 'update:visible', value: boolean): void; (event: 'retry'): void}>();
</script>
