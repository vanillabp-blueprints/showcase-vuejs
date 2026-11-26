<script setup lang="ts">
import { ref, watch } from 'vue';
import { mdiFilterRemoveOutline } from '@mdi/js';
import type { Person, SearchQuery } from './generated/official-gui-api';
import FollowUpForm from './FollowUpForm.vue';
import { findPersons } from './taskActions';
import TaskSearchField from './TaskSearchField.vue';
import { isCaseScreen, type ListScreen } from './primaryFilters';
import { shortFormOf } from './userNames';
import { texts } from './wording';

const props = defineProps<{
  screen: ListScreen;
  selectedCount: number;
  // Whether any selected task could take the change; a tool which would send nothing is disabled.
  canAssign: boolean;
  canChange: boolean;
  searchText: string;
  filters: SearchQuery[];
  hasSearches: boolean;
}>();
const emit = defineEmits<{
  claim: [];
  propose: [person: Person];
  mark: [unread: boolean];
  note: [text: string];
  followUp: [day: string | undefined];
  search: [text: string];
  reset: [];
}>();

const nothingSelected = () => props.selectedCount === 0;
const cannotChange = () => nothingSelected() || !props.canChange;
const cannotAssign = () => nothingSelected() || !props.canAssign;

const searchDelayInMilliseconds = 250;

const proposeOpen = ref(false);
const query = ref('');
const hits = ref<Person[]>([]);
const searched = ref(false);
let searchTimer: ReturnType<typeof setTimeout> | undefined;

// Typing asks the server for persons after a short pause; an answer of an older question is dropped.
watch(query, (typed) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    const found = await findPersons(typed).catch(() => []);
    if (typed !== query.value) return;
    hits.value = found;
    searched.value = true;
  }, searchDelayInMilliseconds);
});

const choose = (person: Person) => {
  proposeOpen.value = false;
  emit('propose', person);
};

watch(proposeOpen, (open) => {
  if (open) return;
  query.value = '';
  hits.value = [];
  searched.value = false;
});

const followUpOpen = ref(false);

const chooseFollowUp = (day: string | undefined) => {
  followUpOpen.value = false;
  emit('followUp', day);
};

const noteOpen = ref(false);
const noteText = ref('');

const saveNote = () => {
  noteOpen.value = false;
  emit('note', noteText.value);
  noteText.value = '';
};
</script>

<template>
  <div class="task-toolbar" data-testid="task-toolbar" role="toolbar" :aria-label="texts().toolbar">
    <!-- The tools of a case are the note and the search; the rest are tools of tasks. -->
    <template v-if="!isCaseScreen(screen)">
      <v-btn variant="text" size="small" :disabled="cannotAssign()" @click="emit('claim')">{{ texts().toolClaim }}</v-btn>

      <v-btn variant="text" size="small" :disabled="cannotAssign()">
        {{ texts().toolPropose }}
        <!-- The details lie over the list, so the rows stay where they are. -->
        <v-menu v-model="proposeOpen" activator="parent" :close-on-content-click="false">
          <v-card class="details" data-testid="propose-details" min-width="280">
            <v-text-field v-model="query" :label="texts().searchPerson" density="compact" hide-details autofocus />
            <v-list v-if="hits.length > 0" density="compact">
              <v-list-item v-for="person in hits" :key="person.id" :title="person.display ?? person.id" :subtitle="person.email" @click="choose(person)" />
            </v-list>
            <div v-else-if="searched" class="none">{{ texts().noPersonFound }}</div>
          </v-card>
        </v-menu>
      </v-btn>

      <v-btn variant="text" size="small" :disabled="nothingSelected()" @click="emit('mark', false)">{{ texts().toolMarkAsRead }}</v-btn>
      <v-btn variant="text" size="small" :disabled="nothingSelected()" @click="emit('mark', true)">{{ texts().toolMarkAsUnread }}</v-btn>

      <v-btn variant="text" size="small" :disabled="cannotChange()">
        {{ texts().toolFollowUp }}
        <v-menu v-model="followUpOpen" activator="parent" :close-on-content-click="false">
          <FollowUpForm @choose="chooseFollowUp" />
        </v-menu>
      </v-btn>

    </template>

    <v-btn variant="text" size="small" :disabled="cannotChange()">
      {{ texts().toolNote }}
      <v-menu v-model="noteOpen" activator="parent" :close-on-content-click="false">
        <v-card class="details" data-testid="note-details" min-width="320">
          <v-textarea v-model="noteText" :label="texts().noteLabel" rows="3" density="compact" hide-details autofocus />
          <div class="buttons">
            <v-btn variant="text" size="small" @click="noteOpen = false">{{ texts().cancel }}</v-btn>
            <v-btn variant="tonal" size="small" @click="saveNote">{{ texts().save }}</v-btn>
          </div>
        </v-card>
      </v-menu>
    </v-btn>

    <v-btn variant="text" size="small" :disabled="!hasSearches" :prepend-icon="mdiFilterRemoveOutline" @click="emit('reset')">{{ texts().resetSearches }}</v-btn>

    <TaskSearchField :screen="screen" :text="searchText" :filters="filters" @search="emit('search', $event)" />
  </div>
</template>

<style scoped>
.task-toolbar { display: flex; align-items: center; gap: 4px; padding: 4px 8px; }
.details { padding: 8px; }
.none { padding: 8px; opacity: 0.7; }
.buttons { display: flex; justify-content: flex-end; gap: 4px; padding-top: 8px; }
</style>
