<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { loadCurrentUser } from './currentUser';
import type { User } from './generated/official-gui-api';

const currentUser = ref<User>();

onMounted(async () => {
  currentUser.value = await loadCurrentUser();
});
</script>

<template>
  <main>
    <span v-if="currentUser" data-testid="current-user">{{ currentUser.display ?? currentUser.id }}</span>
  </main>
</template>
