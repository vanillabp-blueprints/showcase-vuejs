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
    <template v-if="currentUser">
      <span data-testid="current-user">{{ currentUser.display ?? currentUser.id }}</span>
      <!-- A plain link: the browser has to follow the redirects to the provider and back. -->
      <a href="/logout" data-testid="logout">Log out</a>
    </template>
  </main>
</template>
