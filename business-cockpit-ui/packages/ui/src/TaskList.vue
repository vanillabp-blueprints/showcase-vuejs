<script setup lang="ts">
import { mdiAccount, mdiAccountMultiple } from '@mdi/js';
import { computed, ref, watch } from 'vue';
import { defaultPrimaryFilter } from './counts';
import { dateFormatterOf } from './formatting';
import type { Person, UserTask } from './generated/official-gui-api';
import { fixedColumnsOf, textOf, type TaskColumn } from './taskColumns';
import { fetchFirstTasks, type TaskScreen } from './taskListFetch';
import { initialsOf, shortFormOf } from './userNames';
import { language, texts } from './wording';

const props = defineProps<{ screen: TaskScreen }>();

const tasks = ref<UserTask[]>([]);
const columns = computed<TaskColumn[]>(() => fixedColumnsOf(defaultPrimaryFilter));

watch(
  () => props.screen,
  async (screen) => {
    const loaded = await fetchFirstTasks(screen);
    // The user may have gone to the other list while the answer was on its way.
    if (screen === props.screen) tasks.value = loaded;
  },
  { immediate: true },
);

const dateOf = (timestamp: string | undefined): string =>
  timestamp ? dateFormatterOf(language.value).format(new Date(timestamp)) : '';

const taskPageOf = (task: UserTask): string => `/tasks/${task.id}`;
const personsOf = (task: UserTask): Person[] => task.candidateUsers ?? [];
</script>

<template>
  <v-table class="task-list" density="compact" :aria-label="texts().taskListLabel">
    <thead>
      <tr data-testid="task-header">
        <th v-for="column in columns" :key="column.path" :data-column="column.path">
          <v-icon v-if="column.path === 'candidateUsers'" :icon="mdiAccountMultiple" :aria-label="texts()[column.heading!]" />
          <template v-else-if="column.heading">{{ texts()[column.heading] }}</template>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="task in tasks" :key="task.id" data-testid="task-row">
        <td data-column="id"><v-checkbox-btn :aria-label="textOf(task.title, language)" /></td>
        <td data-column="businessId">{{ task.businessId }}</td>
        <td data-column="workflowTitle">{{ textOf(task.workflowTitle, language) }}</td>
        <td data-column="title">
          <!-- A real link, and a task opens in a tab of its own. -->
          <a :href="taskPageOf(task)" target="_blank" rel="noopener">{{ textOf(task.title, language) }}</a>
        </td>
        <td data-column="dueDate">{{ dateOf(task.dueDate) }}</td>
        <td data-column="assignee">
          <span v-if="task.assignee">
            {{ shortFormOf(task.assignee) }}
            <v-tooltip activator="parent" location="bottom">
              <div>{{ task.assignee.display ?? task.assignee.id }}</div>
              <div>{{ task.assignee.id }}</div>
              <div v-if="task.assignee.email">{{ task.assignee.email }}</div>
            </v-tooltip>
          </span>
        </td>
        <td data-column="candidateUsers">
          <v-icon v-if="personsOf(task).length > 0" :icon="personsOf(task).length === 1 ? mdiAccount : mdiAccountMultiple" />
        </td>
        <td data-column="note">{{ task.note }}</td>
      </tr>
    </tbody>
  </v-table>
</template>
