<script setup lang="ts">
import type { BcElementProps } from '@acme/bc-module-kit';

defineProps<{ currentUser?: { id: string }; showNotification: BcElementProps['showNotification'] }>();
</script>

<template>
  <button data-testid="header-button" @click="showNotification({ level: 'info', text: 'Header button clicked' })">Hello {{ currentUser?.id ?? 'nobody' }}</button>
</template>
