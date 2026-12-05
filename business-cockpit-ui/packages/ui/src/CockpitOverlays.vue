<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue';
import { dismissToast, overlays } from './cockpitOverlays';

// How long a toast stays when the user does not click it away.
const TOAST_MS = 5000;

const dialogPlace = useTemplateRef<HTMLElement>('dialogPlace');

// The web component belongs to the dialog while it is open.
watch(() => overlays.dialog, async (dialog) => {
  await nextTick();
  if (dialog) dialogPlace.value?.append(dialog.element);
});
</script>

<template>
  <v-dialog :model-value="overlays.dialog !== undefined" persistent max-width="640" data-testid="part-dialog">
    <v-card><div ref="dialogPlace" class="dialog-place" /></v-card>
  </v-dialog>
  <div class="toasts" data-testid="toasts">
    <v-snackbar
      v-for="(toast, index) in overlays.toasts"
      :key="toast.id"
      :model-value="true"
      :timeout="toast.sticky ? -1 : TOAST_MS"
      :color="toast.level"
      :style="{ marginBottom: `${index * 64}px` }"
      :data-testid="`toast-${toast.level}`"
      location="bottom"
      @update:model-value="dismissToast(toast.id)"
    >
      <div :data-testid="`toast-text-${toast.level}`" class="toast-text" @click="dismissToast(toast.id)">{{ toast.text }}</div>
    </v-snackbar>
  </div>
</template>

<style scoped>
.toast-text {
  cursor: pointer;
}
</style>
