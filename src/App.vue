<template>
  <main class="container">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1>История тренировок</h1>
        <p class="subtitle">Выгрузите матчи в лобби и узнайте свой винрейт.</p>
      </div>
      <button type="button" class="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[var(--surface-card)] px-4 py-2.5 text-sm text-[var(--text-color)] transition-colors hover:bg-[var(--surface-100)]"
        aria-haspopup="dialog" @click="accountDialog = true">
        <span :class="['h-2 w-2 rounded-full', state.authenticated ? 'bg-emerald-400' : 'bg-amber-400']"></span>
        {{ state.authenticated ? 'Аккаунт подключён' : 'Подключить аккаунт' }}
      </button>
    </header>
    <SteamAccount v-model:visible="accountDialog" :authenticated="state.authenticated" :status="state.status" :message="state.message" :qr="state.qr" @retry="retrySignIn" />
    <SearchControls v-model:fromDate="fromDate" :busy="busy"
      :disabled="!state.authenticated || busy || filtering || detailsLoading || pendingDetails > 0" @search="findMatches" />
    <div v-if="busy" class="flex min-h-48 flex-col items-center justify-center gap-4 text-center" role="status" aria-live="polite">
      <ProgressSpinner style="width: 42px; height: 42px" strokeWidth="4" aria-label="Идёт поиск матчей" />
      <div><strong>Идёт поиск матчей</strong><p class="muted mt-2">{{ state.message }}</p></div>
    </div>
    <template v-else>
      <div class="status" role="status" aria-live="polite">
        <span class="dot"></span>{{ state.message }}
        <span v-if="state.summary?.status === 'partial'">· промежуточные данные</span>
      </div>
      <p v-if="state.diagnostics" class="diagnostics">
        За этот поиск Steam вернул {{ state.diagnostics.received }} матчей, из них тренировочных лобби: {{ state.diagnostics.practice }}.
        <a v-if="state.summary" href="/api/download/history-diagnostics.json">Скачать данные для проверки</a>
      </p>
      <template v-if="state.summary">
        <MatchStats :summary="displaySummary" :partial="state.summary.status === 'partial' || (verified && (filtering || unverifiedCount > 0))" />
        <MatchResults :matches="filteredMatches" v-model:verified="verified" :busy="busy" :hasSummary="true"
          :filtering="filtering" :checkedCount="checkedCount" :totalMatches="state.matches.length" :unverifiedCount="unverifiedCount"
          :drawerVisible="drawerVisible" @select="openMatch" />
      </template>
    </template>
    <MatchDrawer v-model:visible="drawerVisible" :match="selectedMatch" :details="selectedDetails" :loading="detailsLoading"
      :error="detailError" :busy="busy" :authenticated="state.authenticated" @retry="loadSelectedDetails" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import verifiedPlayers from './verified-players.json';
import { getUnixTime, startOfDay } from 'date-fns';

import ProgressSpinner from 'primevue/progressspinner';
import SteamAccount from './components/SteamAccount.vue';
import SearchControls from './components/SearchControls.vue';
import MatchStats from './components/MatchStats.vue';
import MatchResults from './components/MatchResults.vue';
import MatchDrawer from './components/MatchDrawer.vue';
import type { Match, MatchDetails } from './types';

interface State {
  status: string; message: string; authenticated: boolean; qr?: string; matches: Match[];
  diagnostics?: { pages: number; received: number; practice: number; lobbyTypes: Record<string, number> };
  summary?: { account_id: string; status: string; practice_matches: number; wins: number; losses: number; unknown: number; winrate_percent: number | null };
}
const state = ref<State>({status: 'idle', message: 'Подключение к локальному серверу', authenticated: false, matches: []});
const accountDialog = ref(false);
watch(() => state.value.status, status => {
  if ((status === 'login' || status === 'conflict') && !state.value.authenticated) accountDialog.value = true;
});
watch(() => state.value.authenticated, (authenticated, previous) => {
  if (authenticated) accountDialog.value = false;
  else if (previous) accountDialog.value = true;
});
const searchStarting = ref(false);
const fromDate = ref<Date | null>(null);
const verified = ref(false);
const busy = computed(() => searchStarting.value || state.value.status === 'running');
const verifiedIds = new Set(verifiedPlayers);
const selectedMatch = ref<Match | null>(null);
const drawerVisible = ref(false);
watch(drawerVisible, visible => { if (!visible) selectedMatch.value = null; });
const selectedDetails = ref<MatchDetails | null>(null);
const detailsLoading = ref(false);
const pendingDetails = ref(0);
const detailError = ref('');
const filtering = ref(false);
const checkedCount = ref(0);
const matchChecks = ref<Record<string, boolean | null>>({});
const detailsCache = new Map<string, MatchDetails>();
let detailQueue: Promise<void> = Promise.resolve();
let filterGeneration = 0;
let drawerGeneration = 0;
const sorted = computed(() => [...state.value.matches].sort((a,b) => (b.start_time ?? 0) - (a.start_time ?? 0)));
const filteredMatches = computed(() => verified.value ? sorted.value.filter(match => matchChecks.value[match.match_id] === true) : sorted.value);
const unverifiedCount = computed(() => state.value.matches.filter(match => matchChecks.value[match.match_id] !== true && matchChecks.value[match.match_id] !== false).length);
const displaySummary = computed(() => {
  const matches = filteredMatches.value;
  const wins = matches.filter(match => match.winner === true).length;
  const losses = matches.filter(match => match.winner === false).length;
  return {practice_matches: matches.length, wins, losses, unknown: matches.length - wins - losses,
    winrate_percent: wins + losses ? 100 * wins / (wins + losses) : null};
});
function getDetails(matchId: string): Promise<MatchDetails> {
  const cached = detailsCache.get(matchId);
  if (cached) return Promise.resolve(cached);
  const task = detailQueue.then(async () => {
    const existing = detailsCache.get(matchId);
    if (existing) return existing;
    pendingDetails.value++;
    try {
      const response = await fetch('/api/matches/' + encodeURIComponent(matchId));
      if (!response.ok) throw new Error('Данные матча недоступны');
      const result: MatchDetails = await response.json();
      detailsCache.set(matchId, result);
      return result;
    } finally {
      pendingDetails.value--;
    }
  });
  detailQueue = task.then(() => undefined, () => undefined);
  return task;
}
function openMatch(match: Match) {
  selectedMatch.value = match;
  drawerVisible.value = true;
  void loadSelectedDetails();
}
async function loadSelectedDetails() {
  const match = selectedMatch.value;
  if (!match) return;
  const generation = ++drawerGeneration;
  selectedDetails.value = null;
  detailError.value = '';
  detailsLoading.value = true;
  try {
    const result = await getDetails(match.match_id);
    if (generation === drawerGeneration) selectedDetails.value = result;
  } catch {
    if (generation === drawerGeneration) detailError.value = busy.value ? 'Состав будет доступен после завершения поиска.' : 'Не удалось получить состав матча из Steam.';
  } finally {
    if (generation === drawerGeneration) detailsLoading.value = false;
  }
}
watch(verified, async enabled => {
  const generation = ++filterGeneration;
  if (!enabled) { filtering.value = false; return; }
  filtering.value = true;
  checkedCount.value = 0;
  const accountId = Number(state.value.summary?.account_id);
  const accountKnown = Number.isSafeInteger(accountId) && accountId > 0;
  for (const match of state.value.matches) {
    if (generation !== filterGeneration) return;
    try {
      const details = await getDetails(match.match_id);
      const players = details.players ?? [];
      const found = accountKnown && players.some(player => player.account_id != null && player.account_id !== accountId && verifiedIds.has(player.account_id));
      matchChecks.value[match.match_id] = found ? true : !accountKnown || !players.length || players.some(player => !player.account_id || player.account_id === 4294967295) ? null : false;
    } catch { matchChecks.value[match.match_id] = null; }
    checkedCount.value++;
  }
  if (generation === filterGeneration) filtering.value = false;
});
async function retrySignIn() {
  try {
    const response = await fetch('/auth/retry', {method: 'POST'});
    if (!response.ok) throw new Error();
    await refresh();
  } catch {
    state.value.message = 'Не удалось повторить вход в Steam';
  }
}
async function findMatches() {
  searchStarting.value = true;
  try {
    verified.value = false;
    matchChecks.value = {};
    detailsCache.clear();
    const fromTime = fromDate.value ? getUnixTime(startOfDay(fromDate.value)) : undefined;
    const response = await fetch('/api/search', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({fromTime})});
    if (!response.ok) throw new Error();
    await refresh();
  } catch {
    state.value.message = 'Не удалось начать поиск матчей';
  } finally {
    searchStarting.value = false;
  }
}
async function refresh() {
  const response = await fetch('/api/state');
  if (!response.ok) throw new Error();
  state.value = await response.json();
}
let timer: ReturnType<typeof setTimeout>;
let closed = false;
async function poll() {
  try { await refresh(); }
  catch { state.value.message = 'Нет связи с локальным сервером'; }
  if (!closed) timer = setTimeout(poll, 1500);
}
onMounted(poll);
onUnmounted(() => { closed = true; clearTimeout(timer); });
</script>
