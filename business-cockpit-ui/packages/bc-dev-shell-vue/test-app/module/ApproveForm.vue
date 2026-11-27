<script setup lang="ts">
defineProps<{ userTask: { title: Record<string, string> } }>();
</script>

<template>
  <section>
    <h2 data-testid="form-heading">Approve: {{ userTask.title.en }}</h2>
  </section>
</template>
