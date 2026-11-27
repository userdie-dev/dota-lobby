<script setup lang="ts">
import Button from 'primevue/button'
import Card from 'primevue/card'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import InputNumber from 'primevue/inputnumber'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { useHistoryScan } from './composables/useHistoryScan'

const { label, matches, status, running, log, saved, steps, dateFrom, dateTo, stats, save, scan, stop } = useHistoryScan()
</script>

<template>
  <main class="mx-auto max-w-[1200px] px-5 py-8 md:px-12 md:py-12">
    <header class="mb-9 flex items-start justify-between gap-4">
      <div>
        <p class="m-0 text-[11px] font-bold tracking-[2px] text-emerald-300">DOTA 2 · ИСТОРИЯ МАТЧЕЙ</p>
        <h1 class="mb-2 mt-2 text-3xl font-bold tracking-tight md:text-[38px]">Поиск игр в лобби</h1>
        <p class="m-0 leading-relaxed text-slate-400">Соберите матчи выбранного типа и узнайте винрейт по известным исходам.</p>
      </div>
      <Tag value="Windows OCR" severity="secondary" rounded />
    </header>

    <Card>
      <template #content>
        <div class="grid gap-6 md:grid-cols-[1fr_275px] md:gap-12">
          <div>
            <h2 class="mb-3 mt-0 text-xl font-semibold">Перед началом</h2>
            <p class="mb-3 text-sm leading-relaxed text-slate-400">Откройте личную историю матчей в Dota 2, перейдите к началу списка и оставьте заголовки таблицы видимыми. После запуска за 5 секунд переключитесь в игру.</p>
            <p class="text-xs leading-relaxed text-slate-400">Нужны русский язык интерфейса и компонент распознавания текста Windows. Игра должна быть видна на основном экране.</p>
          </div>
          <div class="grid gap-3">
            <label for="game-type" class="grid gap-1.5 text-xs text-slate-300">Тип игры
              <InputText id="game-type" v-model="label" :disabled="running" />
            </label>
            <label for="date-from" class="grid gap-1.5 text-xs text-slate-300">Дата с (включительно)
              <InputText id="date-from" v-model="dateFrom" type="date" :max="dateTo || undefined" :disabled="running" />
            </label>
            <label for="date-to" class="grid gap-1.5 text-xs text-slate-300">Дата по (включительно)
              <InputText id="date-to" v-model="dateTo" type="date" :min="dateFrom || undefined" :disabled="running" />
            </label>
            <p class="m-0 text-xs leading-relaxed text-slate-400">Оставьте границы пустыми, чтобы не ограничивать период.</p>
            <label for="scroll-step" class="grid gap-1.5 text-xs text-slate-300">Шаг колеса
              <InputNumber inputId="scroll-step" :modelValue="steps" :min="1" :max="6" :disabled="running" showButtons @update:modelValue="steps = $event ?? 1" />
            </label>
            <Button v-if="!running" label="Начать поиск" icon="pi pi-play" @click="scan" />
            <Button v-else label="Остановить" icon="pi pi-stop" severity="warn" @click="stop" />
          </div>
        </div>
      </template>
    </Card>

    <div class="my-5 flex items-center gap-2.5 text-sm text-slate-300" role="status" aria-live="polite">
      <span class="h-2 w-2 shrink-0 rounded-full bg-emerald-300" :class="{ pulse: running }"></span>{{ status }}
    </div>

    <section class="mb-6 grid grid-cols-1 gap-3.5 md:grid-cols-3" aria-label="Сводка">
      <Card><template #content><p class="m-0 text-[10px] tracking-widest text-slate-400">НАЙДЕНО</p><strong class="my-3 block text-3xl">{{ matches.length }}</strong><p class="m-0 text-xs text-slate-400">игр выбранного типа</p></template></Card>
      <Card><template #content><p class="m-0 text-[10px] tracking-widest text-slate-400">ПОБЕДЫ / ПОРАЖЕНИЯ</p><strong class="my-3 block text-3xl">{{ stats.win }} <span class="text-slate-500">/</span> {{ stats.loss }}</strong><p class="m-0 text-xs text-slate-400">неизвестно: {{ stats.unknown }}</p></template></Card>
      <Card><template #content><p class="m-0 text-[10px] tracking-widest text-slate-400">ВИНРЕЙТ</p><strong class="my-3 block" :class="stats.win + stats.loss ? 'text-3xl' : 'text-xl'">{{ stats.rate }}</strong><p class="m-0 text-xs text-slate-400">известен исход: {{ stats.win + stats.loss }} из {{ matches.length }}</p></template></Card>
    </section>

    <Card>
      <template #content>
        <div class="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div><p class="m-0 text-[11px] font-bold tracking-[2px] text-emerald-300">РЕЗУЛЬТАТЫ</p><h2 class="mb-0 mt-2 text-xl font-semibold">Найденные матчи</h2></div>
          <Button label="Скачать Excel" icon="pi pi-download" severity="secondary" outlined :disabled="running" @click="save" />
        </div>
        <DataTable :value="matches" size="small" scrollable>
          <template #empty><div class="py-8 text-center text-sm text-slate-400">Пока нет найденных матчей</div></template>
          <Column header="Дата и начало"><template #body="{ data }">{{ data.date }} · {{ data.time }}</template></Column>
          <Column field="hero" header="Герой" />
          <Column field="duration" header="Длительность" />
          <Column field="type" header="Тип игры" />
          <Column header="Результат"><template #body="{ data }">{{ data.result }}{{ data.review ? ' ⚠' : '' }}</template></Column>
        </DataTable>
        <p v-if="saved" class="mt-4 break-all text-xs text-slate-400">Файл: {{ saved }}</p>
        <Message v-for="(line, index) in log" :key="index" severity="warn" size="small" class="mt-3">{{ line }}</Message>
      </template>
    </Card>
  </main>
</template>
