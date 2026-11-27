<template>
  <section class="panel search-panel" aria-labelledby="search-heading">
    <div class="search-heading"><p class="eyebrow">ПОИСК</p><h2 id="search-heading">Параметры поиска</h2></div>
    <div class="search-controls">
      <div class="search-date">
        <label for="from-date">Матчи начиная с даты (включительно)</label>
        <DatePicker :modelValue="fromDate" @update:modelValue="emit('update:fromDate', $event as Date | null)" inputId="from-date"
          dateFormat="dd.mm.yy" :disabled="busy" showIcon showButtonBar fluid placeholder="За всё время" />
      </div>
      <Button type="button" :disabled="disabled" label="Найти" @click="emit('search')" />
    </div>
  </section>
</template>
<script setup lang="ts">
import Button from 'primevue/button';
import DatePicker from 'primevue/datepicker';
defineProps<{fromDate: Date | null; busy: boolean; disabled: boolean}>();
const emit = defineEmits<{(event: 'update:fromDate', value: Date | null): void; (event: 'search'): void}>();
</script>
