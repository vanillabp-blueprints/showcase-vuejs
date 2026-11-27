<script setup lang="ts">
import { mdiBell, mdiFormatListChecks, mdiAccountCheck, mdiBriefcaseOutline, mdiLogout } from '@mdi/js';
import { computed } from 'vue';
import type { User } from './generated/official-gui-api';
import { addressOf } from './addresses';
import RightsOverview from './RightsOverview.vue';
import UserBadge from './UserBadge.vue';
import { themeChoice, themeChoices } from './theme';
import { language, languages, texts } from './wording';

const props = defineProps<{ user: User }>();
const isOpen = defineModel<boolean>({ required: true });

const themeTexts = { system: 'themeSystem', light: 'themeLight', dark: 'themeDark' } as const;

const entries = computed(() => [
  { screen: 'all-tasks' as const, label: texts().allTasks, icon: mdiFormatListChecks },
  { screen: 'my-tasks' as const, label: texts().myTasks, icon: mdiAccountCheck },
  { screen: 'cases' as const, label: texts().cases, icon: mdiBriefcaseOutline },
  { screen: 'notifications' as const, label: texts().notifications, icon: mdiBell },
]);

</script>

<template>
  <v-navigation-drawer v-model="isOpen" temporary location="right" data-testid="menu">
    <div class="user" data-menu-part="user">
      <UserBadge :user="props.user" test-id="user-badge" />
      <RightsOverview :user="props.user" />
    </div>
    <v-divider />
    <v-list>
      <v-list-item
        v-for="entry in entries"
        :key="entry.screen"
        :to="addressOf(entry.screen)"
        :prepend-icon="entry.icon"
        :title="entry.label"
        :data-menu-part="entry.screen"
        @click="isOpen = false"
      />
    </v-list>
    <v-divider />
    <div class="language" data-menu-part="language">
      <div>{{ texts().language }}</div>
      <v-btn-toggle v-if="languages.length > 1" v-model="language" mandatory density="compact" divided>
        <v-btn v-for="choice in languages" :key="choice.code" :value="choice.code">{{ choice.name }}</v-btn>
      </v-btn-toggle>
    </div>
    <v-divider />
    <div class="theme" data-menu-part="theme">
      <div>{{ texts().theme }}</div>
      <v-btn-toggle v-model="themeChoice" mandatory density="compact" divided data-testid="theme-switch">
        <v-btn v-for="choice in themeChoices" :key="choice" :value="choice">{{ texts()[themeTexts[choice]] }}</v-btn>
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
.language,
.theme {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
}
</style>
