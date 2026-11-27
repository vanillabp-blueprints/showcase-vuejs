<script setup lang="ts">
defineProps<{ area: string }>();
</script>

<template>
  <p data-testid="area-part">Area {{ area }}</p>
</template>
