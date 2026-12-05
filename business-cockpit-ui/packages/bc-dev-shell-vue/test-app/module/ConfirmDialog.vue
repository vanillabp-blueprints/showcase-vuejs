<script setup lang="ts">
defineProps<{ data: { question: string }; closeDialog: (result?: unknown) => Promise<void> }>();
</script>

<template>
  <section>
    <p data-testid="dialog-question">{{ data.question }}</p>
    <button data-testid="dialog-yes" @click="closeDialog('yes')">Yes</button>
    <button data-testid="dialog-no" @click="closeDialog('no')">No</button>
  </section>
</template>
