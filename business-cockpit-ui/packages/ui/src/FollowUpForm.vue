<script setup lang="ts">
import { ref } from 'vue';
import { texts } from './wording';

// A day sets the follow-up date, no day clears it.
const emit = defineEmits<{ choose: [day: string | undefined] }>();

const day = ref('');
</script>

<template>
  <v-card class="follow-up-form" data-testid="follow-up-details" min-width="260">
    <v-text-field v-model="day" type="date" :label="texts().followUpDateLabel" density="compact" hide-details />
    <div class="buttons">
      <v-btn variant="text" size="small" @click="emit('choose', undefined)">{{ texts().deleteFollowUp }}</v-btn>
      <v-btn variant="tonal" size="small" :disabled="day === ''" @click="emit('choose', day)">{{ texts().setFollowUp }}</v-btn>
    </div>
  </v-card>
</template>

<style scoped>
.follow-up-form { padding: 8px; }
.buttons { display: flex; justify-content: flex-end; gap: 4px; padding-top: 8px; }
</style>
