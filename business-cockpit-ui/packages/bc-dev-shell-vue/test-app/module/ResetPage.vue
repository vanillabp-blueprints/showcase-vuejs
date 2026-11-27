<script setup lang="ts">
defineProps<{ currentUser?: { id: string }; language: string }>();
</script>

<template>
  <section>
    <h2>Reset the data</h2>
    <p data-testid="reset-user">User {{ currentUser?.id ?? 'nobody' }}</p>
    <p data-testid="reset-language">Language {{ language }}</p>
  </section>
</template>
