<script setup lang="ts">
import { mdiBell, mdiFormatListChecks, mdiAccountCheck, mdiBriefcaseOutline, mdiLogout } from '@mdi/js';
import { computed } from 'vue';
import type { User } from './generated/official-gui-api';
import { screens } from './router';
import { initialsOf, shortFormOf } from './userNames';
import { language, languages, texts } from './wording';

const props = defineProps<{ user: User }>();
const isOpen = defineModel<boolean>({ required: true });

const entries = computed(() => [
  { screen: 'all-tasks', label: texts().allTasks, icon: mdiFormatListChecks },
  { screen: 'my-tasks', label: texts().myTasks, icon: mdiAccountCheck },
  { screen: 'cases', label: texts().cases, icon: mdiBriefcaseOutline },
  { screen: 'notifications', label: texts().notifications, icon: mdiBell },
]);

const pathOf = (screen: string): string => screens.find(({ name }) => name === screen)!.path;
</script>

<template>
  <v-navigation-drawer v-model="isOpen" temporary location="right" data-testid="menu">
    <div class="user" data-menu-part="user">
      <v-avatar color="primary" size="40" data-testid="user-badge">
        {{ initialsOf(props.user) }}
        <v-tooltip activator="parent" location="bottom">
          <div>{{ props.user.display ?? props.user.id }}</div>
          <div>{{ props.user.id }}</div>
          <div v-if="props.user.email">{{ props.user.email }}</div>
        </v-tooltip>
      </v-avatar>
      <span data-testid="user-short-name">{{ shortFormOf(props.user) }}</span>
    </div>
    <v-divider />
    <v-list>
      <v-list-item
        v-for="entry in entries"
        :key="entry.screen"
        :to="pathOf(entry.screen)"
        :prepend-icon="entry.icon"
        :title="entry.label"
        :data-menu-part="entry.screen"
        @click="isOpen = false"
      />
    </v-list>
    <v-divider />
    <div class="language" data-menu-part="language">
      <div>{{ texts().language }}</div>
      <v-btn-toggle v-model="language" mandatory density="compact" divided>
        <v-btn v-for="choice in languages" :key="choice.code" :value="choice.code">{{ choice.name }}</v-btn>
      </v-btn-toggle>
    </div>
    <v-divider />
    <v-list>
      <!-- A plain link: the browser has to follow the redirects to the provider and back. -->
      <v-list-item href="/logout" :prepend-icon="mdiLogout" :title="texts().logout" data-testid="logout" data-menu-part="logout" />
    </v-list>
  </v-navigation-drawer>
</template>

<style scoped>
.user {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-4);
}
.language {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
}
</style>
