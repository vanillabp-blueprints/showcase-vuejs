<script setup lang="ts">
import type { User } from './generated/official-gui-api';
import { initialsOf } from './userNames';

defineProps<{ user: User; testId: string }>();
</script>

<template>
  <v-avatar color="primary" size="40" :data-testid="testId">
    {{ initialsOf(user) }}
    <v-tooltip activator="parent" location="bottom">
      <div>{{ user.display ?? user.id }}</div>
      <div>{{ user.id }}</div>
      <div v-if="user.email">{{ user.email }}</div>
    </v-tooltip>
  </v-avatar>
</template>
