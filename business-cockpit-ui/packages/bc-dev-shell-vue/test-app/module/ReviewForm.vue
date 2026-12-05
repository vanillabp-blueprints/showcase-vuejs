<script setup lang="ts">
import { ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { confirmDialogName } from './names';

const props = defineProps<{
  userTask: { title: Record<string, string>; details?: { amount?: number }; claim: () => Promise<void> };
  language: string;
  currentUser?: { id: string; groups?: { id: string }[] };
  showNotification: BcElementProps['showNotification'];
  openDialog: BcElementProps['openDialog'];
  request: BcElementProps['request'];
}>();

const outcome = ref('');
const attempt = async (what: () => Promise<unknown>) => {
  try {
    outcome.value = `done ${await what()}`;
  } catch (error) {
    outcome.value = (error as Error).message;
  }
};
</script>

<template>
  <section>
    <h2 data-testid="form-heading">Review: {{ userTask.title.en }}</h2>
    <p data-testid="form-amount">Amount {{ userTask.details?.amount }}</p>
    <p data-testid="form-language">Language {{ language }}</p>
    <p data-testid="form-user">User {{ currentUser?.id ?? 'nobody' }}{{ currentUser?.groups?.length ? ` groups ${currentUser.groups.map((group) => group.id)}` : '' }}</p>
    <button data-testid="notify" @click="showNotification({ level: 'success', text: 'Saved' })">Notify</button>
    <button data-testid="notify-sticky" @click="showNotification({ level: 'warning', text: 'Look here', sticky: true })">Notify sticky</button>
    <button data-testid="open-dialog" @click="attempt(() => openDialog({ element: confirmDialogName, entry: 'ConfirmDialog' }, { question: 'Sign it?' }))">Open dialog</button>
    <button data-testid="claim" @click="attempt(() => userTask.claim())">Claim</button>
    <button data-testid="unknown" @click="attempt(() => request('cockpit.somethingElse'))">Unknown</button>
    <p data-testid="outcome">{{ outcome }}</p>
  </section>
</template>
