<script setup lang="ts">
import { computed } from 'vue';
import { counts } from './counts';
import BackToListButton from './BackToListButton.vue';
import HeaderParts from './HeaderParts.vue';
import TaskHeaderActions from './TaskHeaderActions.vue';
import WorkflowHeaderActions from './WorkflowHeaderActions.vue';
import type { User, UserTask } from './generated/official-gui-api';
import { noticeOfCount } from './listCap';
import { router } from './router';
import { addressOf } from './addresses';
import { numberFormatterOf } from './formatting';
import { openTask } from './openTask';
import { openWorkflow } from './openWorkflow';
import { stateOf } from './taskRowLook';
import { language, texts } from './wording';

defineProps<{ title: string; user: User; userName: string }>();
defineEmits<{ openMenu: [] }>();

// A task has the burger menu and the toggle of the lists replaced by the way back to the list.
const isTaskPage = computed(() => router.currentRoute.value.meta.screen === 'task');

// An open task or case gives the header the look of its row in the list.
const openState = computed(() => { const open = openTask.value ?? openWorkflow.value; return open && stateOf(open as UserTask); });

const toggleParts = [
  { screen: 'my-tasks', label: () => texts().myTasks, count: () => counts.myTasks },
  { screen: 'all-tasks', label: () => texts().allTasks, count: () => counts.allTasks },
  { screen: 'cases', label: () => texts().cases, count: () => counts.cases },
] as const;

// A count which has not arrived yet leaves its brackets out.
const labelWithCount = (label: string, count: number | undefined): string =>
  count === undefined ? label : `${label} (${numberFormatterOf(language.value).format(count)})`;
</script>

<template>
  <v-app-bar flat border :class="openState && `state-${openState}`">
    <router-link to="/" class="title">{{ title }}</router-link>
    <div v-if="!isTaskPage" data-testid="list-toggle" class="toggle">
      <v-btn v-for="part in toggleParts" :key="part.screen" :to="addressOf(part.screen)" variant="text" :title="noticeOfCount(part.count())">
        {{ labelWithCount(part.label(), part.count()) }}
      </v-btn>
    </div>
    <v-spacer />
    <TaskHeaderActions />
    <WorkflowHeaderActions />
    <HeaderParts v-if="!isTaskPage" :user="user" />
    <span data-testid="current-user" class="user">{{ userName }}</span>
    <BackToListButton v-if="isTaskPage" />
    <v-app-bar-nav-icon v-else data-testid="menu-button" :aria-label="texts().openMenu" @click="$emit('openMenu')" />
  </v-app-bar>
</template>

<style scoped>
.title {
  margin: 0 var(--space-5);
  font-size: 1.25rem;
  font-weight: 700;
  color: inherit;
  text-decoration: none;
}
.user {
  margin-right: var(--space-2);
}
/* An open task or case gives the header the look of its row in the list, except that no title is struck through here. */
.v-app-bar.state-completed, .v-app-bar.state-cancelled {
  background: color-mix(in srgb, rgb(var(--v-theme-on-surface)) 12%, rgb(var(--v-theme-surface)));
}
.v-app-bar.state-suspended { opacity: 0.6; }
</style>
