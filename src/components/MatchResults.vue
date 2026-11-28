<template>
  <section class="panel results">
    <div class="results-head">
      <div><p class="eyebrow">РЕЗУЛЬТАТЫ</p><h2>Найденные матчи</h2></div>
      <div class="actions flex-wrap items-center">
        <ToggleButton :modelValue="verified" @update:modelValue="emit('update:verified', Boolean($event))"
          onLabel="Проверенные матчи" offLabel="Проверенные матчи" :disabled="busy || !hasMatches" aria-label="Проверенные матчи" />
        <Button v-if="hasSummary" label="Скачать" aria-haspopup="true" aria-controls="export-menu" @click="exportMenu?.toggle($event)" />
        <Button type="button" label="Очистить" severity="danger" outlined :disabled="busy" @click="emit('clear')" />
        <Menu id="export-menu" ref="exportMenu" :model="exportOptions" class="export-menu" popup>
          <template #start><div class="export-menu-heading">Скачать как</div></template>
          <template #item="{ item, props: itemProps }">
            <a v-bind="itemProps.action" class="export-menu-action">
              <span class="export-menu-icon" aria-hidden="true">{{ item.extension }}</span>
              <span class="export-menu-text"><span class="export-menu-label">{{ item.label }}</span><span class="export-menu-description">{{ item.description }}</span></span>
              <span class="export-menu-arrow">Скачать</span>
            </a>
          </template>
        </Menu>
      </div>
    </div>
    <div v-if="verificationProgress?.running" class="flex items-center gap-2 text-sm text-[var(--text-color-secondary)]" role="status">
      <ProgressSpinner style="width: 18px; height: 18px" strokeWidth="5" aria-label="Загружаем составы" />
      Подготовка фильтра: {{ verificationProgress.checked }} / {{ verificationProgress.total }}
    </div>
    <div class="overflow-auto">
      <DataTable :value="pageMatches" v-model:selection="selection" dataKey="match_id" selectionMode="single"
        :metaKeySelection="false" @row-select="emit('select', $event.data as Match)">
        <Column header="Дата и время"><template #body="{data}">{{ data.start_time == null ? '—' : format(fromUnixTime(data.start_time), 'dd.MM.yyyy HH:mm') }}</template></Column>
        <Column field="match_id" header="Match ID" />
        <Column header="Герой"><template #body="{data}">
          <div class="flex items-center gap-2.5"><HeroAvatar :heroId="data.hero_id" /><span>{{ heroName(data.hero_id) }}</span></div>
        </template></Column>
        <Column header="Длительность"><template #body="{data}">{{ duration(data.duration) }}</template></Column>
        <Column header="Результат"><template #body="{data}">
          <span :class="data.winner == null ? 'unknown' : data.winner ? 'win' : 'loss'">{{ data.winner == null ? 'Неизвестно' : data.winner ? 'Победа' : 'Поражение' }}</span>
        </template></Column>
        <template #empty>{{ verified && verificationProgress?.running ? 'Подготовка списка…' : verified ? 'Нет подтверждённых матчей' : 'Пока нет найденных матчей' }}</template>
      </DataTable>
    </div>
    <Paginator v-if="matches.length > pageSize" v-model:first="first" :rows="pageSize" :totalRecords="matches.length"
      class="match-paginator" :pageLinkSize="5" template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink" />
  </section>
</template>
<script setup lang="ts">
import {computed, ref, watch} from 'vue';
import {format, fromUnixTime} from 'date-fns';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Paginator from 'primevue/paginator';
import ToggleButton from 'primevue/togglebutton';
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import ProgressSpinner from 'primevue/progressspinner';
import HeroAvatar from './HeroAvatar.vue';
import {duration, heroName} from '../hero';
import type {Match} from '../types';
const props = defineProps<{matches: Match[]; verified: boolean; busy: boolean; hasSummary: boolean; hasMatches: boolean; drawerVisible: boolean; verificationProgress?: {checked: number; total: number; running: boolean}}>();
const emit = defineEmits<{(event: 'select', match: Match): void; (event: 'clear'): void; (event: 'update:verified', value: boolean): void}>();
const exportMenu = ref<InstanceType<typeof Menu> | null>(null);
const exportOptions = [
  {label: 'Excel', extension: 'XLS', description: 'Таблица с форматированием', command: () => { window.location.href = '/api/download/matches.xlsx'; }},
  {label: 'JSON', extension: '{ }', description: 'Структурированные данные', command: () => { window.location.href = '/api/download/matches.json'; }},
  {label: 'CSV', extension: 'CSV', description: 'Универсальная таблица', command: () => { window.location.href = '/api/download/matches.csv'; }}
];
const first = ref(0);
const pageSize = 20;
const selection = ref<Match | null>(null);
const pageMatches = computed(() => props.matches.slice(first.value, first.value + pageSize));
watch(() => props.verified, () => { first.value = 0; });
watch(() => props.drawerVisible, visible => { if (!visible) selection.value = null; });
watch(() => props.matches.length, length => { if (first.value >= length) first.value = 0; });
</script>
<style scoped>
:deep(.p-datatable-tbody > tr > td) { border-bottom: 1px solid var(--surface-border); }
:deep(.p-datatable-tbody > tr) { cursor: pointer; transition: background-color 0.15s ease; }
:deep(.p-datatable-tbody > tr:hover) { background: rgba(34, 211, 238, 0.10); }
:deep(.match-paginator) {
  margin-top: 12px;
  padding: 4px 0;
  border: 0;
  background: transparent;
}
:deep(.match-paginator .p-paginator-content),
:deep(.match-paginator .p-paginator-pages) {
  gap: 4px;
}
:deep(.match-paginator .p-paginator-first),
:deep(.match-paginator .p-paginator-prev),
:deep(.match-paginator .p-paginator-page),
:deep(.match-paginator .p-paginator-next),
:deep(.match-paginator .p-paginator-last) {
  min-width: 36px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: #aab0ba;
  background: transparent;
  font-size: 14px;
}
:deep(.match-paginator .p-paginator-page-selected) {
  color: #17181b;
  background: #fafafa;
}
:deep(.match-paginator button:not(:disabled):not(.p-paginator-page-selected):hover) {
  background: #303137;
  color: #fafafa;
}
:deep(.match-paginator button:disabled) { opacity: 0.5; }
</style>
