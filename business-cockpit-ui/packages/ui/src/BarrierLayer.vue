<script setup lang="ts">
defineProps<{ note: string }>();
</script>

<template>
  <!-- As high as the content of the area, so the wheel still scrolls it while a click reaches nothing under it. -->
  <div class="barrier" data-testid="barrier">
    <p class="note" role="status">{{ note }}</p>
  </div>
</template>

<style scoped>
.barrier {
  grid-area: 1 / 1;
  z-index: 1;
  background: color-mix(in srgb, rgb(var(--v-theme-on-surface)) 12%, transparent);
}
.note {
  position: sticky;
  top: var(--space-2);
  margin: var(--space-2);
  padding: var(--space-2) var(--space-3);
  width: fit-content;
  max-width: calc(100% - 2 * var(--space-2));
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  border: 1px solid color-mix(in srgb, rgb(var(--v-theme-on-surface)) 30%, transparent);
  border-radius: var(--radius-1, 4px);
}
</style>
