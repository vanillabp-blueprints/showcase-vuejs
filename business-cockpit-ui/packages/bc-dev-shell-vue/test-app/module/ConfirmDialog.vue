<script setup lang="ts">
import type { BcElementProps } from '@acme/bc-module-kit';

defineProps<{ data: { question: string }; closeDialog: (result?: unknown) => Promise<void>; showNotification: BcElementProps['showNotification'] }>();
</script>

<template>
  <section>
    <p data-testid="dialog-question">{{ data.question }}</p>
    <input data-testid="dialog-remark" aria-label="Remark" />
    <button data-testid="dialog-notify" @click="showNotification({ level: 'info', text: 'Checked' })">Check</button>
    <button data-testid="dialog-yes" @click="closeDialog('yes')">Yes</button>
    <button data-testid="dialog-no" @click="closeDialog('no')">No</button>
  </section>
</template>
