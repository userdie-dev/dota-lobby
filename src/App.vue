<template>
  <main class="container">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1>История лобби</h1>
      </div>
      <button type="button" class="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[var(--surface-card)] px-4 py-2.5 text-sm text-[var(--text-color)] transition-colors hover:bg-[var(--surface-100)]"
        aria-haspopup="dialog" @click="accountDialog = true">
        <img v-if="state.authenticated && state.account?.avatarUrl" :src="state.account.avatarUrl" alt="" class="h-9 w-9 rounded-full object-cover" @error="hideAccountAvatar" />
        <span v-else :class="['h-2 w-2 rounded-full', state.authenticated ? 'bg-emerald-400' : 'bg-amber-400']"></span>
        <span class="text-left"><span class="block">{{ state.authenticated ? (state.account?.name || 'Аккаунт подключён') : 'Подключить аккаунт' }}</span><small v-if="state.authenticated && state.account" class="block text-xs text-[var(--text-color-secondary)]">Аккаунт подключён · ID {{ state.account.accountId }}</small></span>
      </button>
    </header>
    <SteamAccount v-model:visible="accountDialog" :authenticated="state.authenticated" :status="state.status" :message="state.message" :qr="state.qr" :account="state.account" @retry="retrySignIn" />
    <SearchControls v-model:fromDate="fromDate" :busy="busy"
      :disabled="!state.authenticated || busy || detailsLoading || pendingDetails > 0" @search="findMatches" />
    <div v-if="busy" class="flex min-h-48 flex-col items-center justify-center gap-4 text-center" role="status" aria-live="polite">
      <ProgressSpinner style="width: 42px; height: 42px" strokeWidth="4" aria-label="Идёт поиск матчей" />
      <div><strong>Идёт поиск матчей</strong><p class="muted mt-2">{{ state.message }}</p></div>
    </div>
    <template v-else>
      <div v-if="hasServerSummary && (state.status === 'partial' || state.status === 'complete')" :class="['history-status', state.status === 'complete' ? 'history-status-complete' : 'history-status-partial']" role="status" aria-live="polite">
        <strong>{{ state.status === 'complete' ? 'История за выбранный период просмотрена полностью' : 'История может быть неполной' }}</strong>
        <span v-if="state.status === 'partial'">{{ state.message }}</span>
      </div>
      <div v-else-if="state.message && state.message !== 'Steam подключён. Выберите дату и нажмите «Найти»'" class="status" role="status" aria-live="polite">
        <span class="dot"></span>{{ state.message }}
      </div>
      <p v-if="state.diagnostics" class="diagnostics">
        За этот поиск Steam вернул {{ state.diagnostics.received }} матчей, из них тренировочных лобби: {{ state.diagnostics.practice }}.
        <a v-if="state.summary" href="/api/download/history-diagnostics.json">Скачать данные для проверки</a>
      </p>
      <p v-if="clearError" class="diagnostics" role="alert">Не удалось очистить историю. Повторите попытку.</p>
      <p v-if="storageError" class="diagnostics">Не удалось сохранить матчи в браузере. Проверьте доступ к хранилищу.</p>
      <template v-if="hasResults">
        <MatchStats :summary="displaySummary" :partial="state.summary?.status !== 'complete' || (verified && unverifiedCount > 0)" />
        <MatchResults :matches="filteredMatches" v-model:verified="verified" :busy="busy" :hasSummary="hasServerSummary" :hasMatches="hasResults"
              :drawerVisible="drawerVisible" :verificationProgress="state.verificationProgress" @select="openMatch" @clear="clearMatches" />
      </template>
    </template>
    <MatchDrawer v-model:visible="drawerVisible" :match="selectedMatch" :details="selectedDetails" :loading="detailsLoading"
      :error="detailError" :busy="busy" :authenticated="state.authenticated" @retry="loadSelectedDetails" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import verifiedPlayers from './verified-players.json';
import { getUnixTime, startOfDay } from 'date-fns';

import ProgressSpinner from 'primevue/progressspinner';
import SteamAccount from './components/SteamAccount.vue';
import SearchControls from './components/SearchControls.vue';
import MatchStats from './components/MatchStats.vue';
import MatchResults from './components/MatchResults.vue';
import MatchDrawer from './components/MatchDrawer.vue';
import type { Match, MatchDetails } from './types';
import { openMatchStore, type StoredMatch } from './match-store.mjs';

interface State {
  status: string; message: string; authenticated: boolean; qr?: string; account?: {accountId: number; steamId: string; name: string | null; avatarUrl: string | null}; matches: Match[];
  verifiedMatches?: Record<string, boolean>;
  playerCounts?: Record<string, number>;
  verificationProgress?: {checked: number; total: number; running: boolean};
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
const clearing = ref(false);
const fromDate = ref<Date | null>(null);
const verified = ref(false);
const busy = computed(() => clearing.value || searchStarting.value || state.value.status === 'running');
const verifiedIds = new Set(verifiedPlayers);
const selectedMatch = ref<Match | null>(null);
const drawerVisible = ref(false);
watch(drawerVisible, visible => { if (!visible) selectedMatch.value = null; });
const selectedDetails = ref<MatchDetails | null>(null);
const detailsLoading = ref(false);
const pendingDetails = ref(0);
const detailError = ref('');
const detailsCache = reactive(new Map<string, MatchDetails>());
let detailQueue: Promise<void> = Promise.resolve();
let drawerGeneration = 0;
const storedRecords = ref<StoredMatch[]>([]);
const activeAccountId = ref<string | null>(null);
const activeFromTime = ref<number | undefined>();
const storageError = ref(false);
const clearError = ref(false);
const storePromise = openMatchStore().catch(() => null);
let libraryTail: Promise<void> = Promise.resolve();
let stateGeneration = 0;
let savedFingerprints = new Map<string, string>();
const hasServerSummary = computed(() => !!state.value.summary && state.value.summary.account_id === activeAccountId.value);
const hasResults = computed(() => hasServerSummary.value || storedRecords.value.length > 0);
const sorted = computed(() => {
  const matches = new Map(storedRecords.value.map(record => [record.match_id, record.match]));
  if (hasServerSummary.value) for (const match of state.value.matches) matches.set(match.match_id, match);
  return [...matches.values()].filter(match => (activeFromTime.value === undefined || match.start_time === undefined || match.start_time >= activeFromTime.value))
    .sort((a,b) => (b.start_time ?? 0) - (a.start_time ?? 0));
});
function syncLibrary(snapshot: State) {
  if (clearing.value) return;
  const accountId = snapshot.authenticated && snapshot.account ? String(snapshot.account.accountId) : null;
  if (!accountId) return;
  const changed = accountId !== activeAccountId.value;
  if (changed) {
    activeAccountId.value = accountId;
    storedRecords.value = [];
    detailsCache.clear();
    savedFingerprints = new Map();
    activeFromTime.value = undefined;
  }
  const incoming = snapshot.summary?.account_id === accountId ? snapshot.matches : [];
  const statuses = snapshot.summary?.account_id === accountId ? snapshot.verifiedMatches ?? {} : {};
  libraryTail = libraryTail.then(async () => {
    const store = await storePromise;
    if (!store) throw new Error('IndexedDB недоступна');
    if (activeAccountId.value !== accountId) return;
    if (changed) {
      const records = await store.read(accountId);
      if (activeAccountId.value !== accountId) return;
      storedRecords.value = records;
      for (const record of records) if (record.details) detailsCache.set(record.match_id, record.details);
    }
    const updates = incoming.filter(match => savedFingerprints.get(match.match_id) !== JSON.stringify([match, statuses[match.match_id]]));
    if (updates.length) {
      await store.merge(accountId, updates, statuses);
      if (activeAccountId.value !== accountId) return;
      for (const match of updates) savedFingerprints.set(match.match_id, JSON.stringify([match, statuses[match.match_id]]));
      storedRecords.value = await store.read(accountId);
    }
    storageError.value = false;
  }).catch(() => { storageError.value = true; });
}
const matchChecks = computed<Record<string, boolean | null>>(() => {
  const accountId = Number(activeAccountId.value);
  const accountKnown = Number.isSafeInteger(accountId) && accountId > 0;
  const storedStatuses = new Map(storedRecords.value.map(record => [record.match_id, record.verified]));
  return Object.fromEntries(sorted.value.map(match => {
    const serverStatus = (hasServerSummary.value ? state.value.verifiedMatches?.[match.match_id] : undefined) ?? storedStatuses.get(match.match_id);
    if (serverStatus !== undefined) return [match.match_id, serverStatus];
    const players = detailsCache.get(match.match_id)?.players ?? [];
    const found = accountKnown && players.some(player => player.account_id != null && player.account_id !== accountId && verifiedIds.has(player.account_id));
    const unknown = !accountKnown || !players.length || players.some(player => !player.account_id || player.account_id === 4294967295);
    return [match.match_id, found ? true : unknown ? null : false];
  }));
});
const filteredMatches = computed(() => verified.value ? sorted.value.filter(match => matchChecks.value[match.match_id] === true && (detailsCache.get(match.match_id)?.players?.length ?? state.value.playerCounts?.[match.match_id]) === 10) : sorted.value);
const unverifiedCount = computed(() => sorted.value.filter(match => matchChecks.value[match.match_id] == null || (matchChecks.value[match.match_id] === true && (detailsCache.get(match.match_id)?.players?.length ?? state.value.playerCounts?.[match.match_id]) == null)).length);
const displaySummary = computed(() => {
  const matches = filteredMatches.value;
  const wins = matches.filter(match => match.winner === true).length;
  const losses = matches.filter(match => match.winner === false).length;
  return {practice_matches: matches.length, wins, losses, unknown: matches.length - wins - losses,
    winrate_percent: wins + losses ? 100 * wins / (wins + losses) : null};
});
function hideAccountAvatar(event: Event) { (event.target as HTMLImageElement).style.display = 'none'; }
function getDetails(matchId: string): Promise<MatchDetails> {
  const cached = detailsCache.get(matchId);
  if (cached) return Promise.resolve(cached);
  const generation = stateGeneration;
  const task = detailQueue.then(async () => {
    if (generation !== stateGeneration) throw new Error('Request cancelled');
    const existing = detailsCache.get(matchId);
    if (existing) return existing;
    pendingDetails.value++;
    try {
      const response = await fetch('/api/matches/' + encodeURIComponent(matchId));
      if (!response.ok) throw new Error('Данные матча недоступны');
      const result: MatchDetails = await response.json();
      if (generation !== stateGeneration) throw new Error('Request cancelled');
      detailsCache.set(matchId, result);
      const accountId = activeAccountId.value;
      if (accountId) {
        await libraryTail;
        try {
          const store = await storePromise;
          if (!store) throw new Error('IndexedDB недоступна');
          await store.saveDetails(accountId, matchId, result);
        }
        catch { storageError.value = true; }
      }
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
async function retrySignIn() {
  try {
    const response = await fetch('/auth/retry', {method: 'POST'});
    if (!response.ok) throw new Error();
    await refresh();
  } catch {
    state.value.message = 'Не удалось повторить вход в Steam';
  }
}
async function clearMatches() {
  const accountId = activeAccountId.value;
  if (!accountId || clearing.value) return;
  clearing.value = true;
  clearError.value = false;
  stateGeneration++;
  try {
    await libraryTail;
    const store = await storePromise;
    if (!store) throw new Error('IndexedDB unavailable');
    const response = await fetch('/api/clear', {method: 'POST'});
    if (!response.ok) throw new Error('Clear failed');
    await store.clear(accountId);
    storedRecords.value = [];
    detailsCache.clear();
    savedFingerprints.clear();
    drawerVisible.value = false;
    activeFromTime.value = undefined;
    verified.value = false;
    const snapshot = await fetch('/api/state');
    if (!snapshot.ok) throw new Error('State unavailable');
    state.value = await snapshot.json();
    storageError.value = false;
  } catch {
    clearError.value = true;
  } finally {
    clearing.value = false;
  }
}
async function findMatches() {
  searchStarting.value = true;
  try {
    verified.value = false;
    const fromTime = fromDate.value ? getUnixTime(startOfDay(fromDate.value)) : undefined;
    const response = await fetch('/api/search', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({fromTime})});
    if (!response.ok) throw new Error();
    activeFromTime.value = fromTime;
    await refresh();
  } catch {
    state.value.message = 'Не удалось начать поиск матчей';
  } finally {
    searchStarting.value = false;
  }
}
async function refresh() {
  const generation = stateGeneration;
  const response = await fetch('/api/state');
  if (!response.ok) throw new Error();
  const snapshot: State = await response.json();
  if (clearing.value || generation !== stateGeneration) return;
  state.value = snapshot;
  syncLibrary(snapshot);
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
