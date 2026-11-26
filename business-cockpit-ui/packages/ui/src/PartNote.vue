<script setup lang="ts">
import { texts } from './wording';

// What a part shows when it could not be shown: why, a button to try again, and after a second failure one to reload the page.
defineProps<{ note: string; canTryAgain: boolean; failedTimes: number; mustReload: boolean }>();
defineEmits<{ retry: [] }>();

const reloadThePage = () => location.reload();
</script>

<template>
  <span class="part-note" role="status" data-testid="part-note">
    {{ note }}
    <v-btn v-if="canTryAgain" size="small" variant="text" data-testid="part-retry" @click="$emit('retry')">{{ texts().partRetry }}</v-btn>
    <v-btn v-if="mustReload || (canTryAgain && failedTimes > 1)" size="small" variant="text" data-testid="part-reload" @click="reloadThePage">
      {{ texts().partReload }}
    </v-btn>
  </span>
</template>

<style scoped>
.part-note {
  color: var(--color-error, inherit);
  font-size: 0.875rem;
}
</style>
