<template>
  <Dialog :visible="visible" @update:visible="emit('update:visible', $event)" header="Аккаунт Steam"
    position="topright" modal dismissableMask :draggable="false" class="!m-4 !w-[min(24rem,calc(100vw-2rem))]">
    <div class="flex flex-col items-center gap-4 text-center">
      <template v-if="authenticated">
        <img v-if="account?.avatarUrl" :src="account.avatarUrl" alt="" class="h-16 w-16 rounded-full object-cover" @error="hideAvatar" />
        <p class="m-0 font-semibold">{{ account?.name || 'Аккаунт подключён' }}</p>
        <p v-if="account" class="muted">ID Dota: {{ account.accountId }}<br />Steam ID: {{ account.steamId }}</p>
      </template>
      <p v-else-if="status === 'conflict'" class="muted">{{ message }}</p>
      <p v-else class="muted">Отсканируйте QR-код через Steam Guard в мобильном приложении.</p>
      <p v-if="!authenticated" class="m-0 text-sm text-amber-300">Перед подключением закройте Dota 2 и не запускайте её до завершения поиска.</p>
      <Button v-if="status === 'conflict'" type="button" label="Повторить вход" @click="emit('retry')" />
      <div v-else-if="!authenticated" class="account-qr">
        <img v-if="qr" :src="qr" width="144" height="144" alt="QR-код Steam Guard для подключения к Dota 2" />
        <span v-else class="text-sm text-[var(--text-color-secondary)]">{{ message }}</span>
      </div>
    </div>
  </Dialog>
</template>
<script setup lang="ts">
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
defineProps<{visible: boolean; authenticated: boolean; status: string; message: string; qr?: string; account?: {accountId: number; steamId: string; name: string | null; avatarUrl: string | null}}>();
function hideAvatar(event: Event) { (event.target as HTMLImageElement).style.display = 'none'; }
const emit = defineEmits<{(event: 'retry'): void; (event: 'update:visible', value: boolean): void}>();
</script>
