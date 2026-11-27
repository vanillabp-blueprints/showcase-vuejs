<script setup lang="ts">
defineProps<{ workflow: { title: Record<string, string> } }>();
</script>

<template>
  <section>
    <h2 data-testid="form-heading">Case: {{ workflow.title.en }}</h2>
  </section>
</template>
