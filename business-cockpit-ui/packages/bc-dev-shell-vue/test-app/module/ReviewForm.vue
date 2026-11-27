<script setup lang="ts">
defineProps<{ userTask: { title: Record<string, string>; details?: { amount?: number } } }>();
</script>

<template>
  <section>
    <h2 data-testid="form-heading">Review: {{ userTask.title.en }}</h2>
    <p data-testid="form-amount">Amount {{ userTask.details?.amount }}</p>
  </section>
</template>
