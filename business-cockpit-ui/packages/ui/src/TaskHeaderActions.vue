<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { signedInUser } from './currentUser';
import FollowUpForm from './FollowUpForm.vue';
import type { Person, UserTask } from './generated/official-gui-api';
import { announceChangeOf, openTask } from './openTask';
import { claimOne, findPersons, markOneAsRead, propose, readTask, setFollowUp, startOfDay, writeNoteOfOne } from './taskActions';
import { texts } from './wording';

// The actions work on the task the page shows; every one asks the same endpoints as the list, for one task.
const screen = 'all-tasks';
const task = computed(() => openTask.value);
const hasEnded = computed(() => !!task.value?.endedAt);
const isSuspended = computed(() => !!task.value?.suspendedAt && !hasEnded.value);
const takesNoAssigning = computed(() => !task.value || hasEnded.value || isSuspended.value);
const isClaimedByMe = computed(() => !!task.value?.assignee && task.value.assignee.id === signedInUser.value?.id);
const isHeldByOther = computed(() => !!task.value?.assignee && !isClaimedByMe.value);

const notice = ref<string>();
const noticeShown = computed({ get: () => !!notice.value, set: (shown) => { if (!shown) notice.value = undefined; } });

// An action shows its effect once the server has accepted it; a refused one shows the task as the server holds it now.
const act = async (call: (current: UserTask) => Promise<void>, showEffect: (current: UserTask) => void) => {
  const current = task.value!;
  try {
    await call(current);
    showEffect(current);
    announceChangeOf(current.id);
  } catch {
    notice.value = texts().actionFailed;
    openTask.value = await readTask(screen, current.id).catch(() => current);
  }
};

const changed = (change: Partial<UserTask>) => (current: UserTask) => { openTask.value = { ...current, ...change }; };

const askingClaimOfColleague = ref(false);
const claimNow = () => act((current) => claimOne(screen, current.id, false), changed({ assignee: signedInUser.value }));
const giveBack = () => act((current) => claimOne(screen, current.id, true), changed({ assignee: undefined }));
const claimOrGiveBack = () => {
  if (isClaimedByMe.value) void giveBack();
  else if (isHeldByOther.value) askingClaimOfColleague.value = true;
  else void claimNow();
};
const answerQuestion = (yes: boolean) => {
  askingClaimOfColleague.value = false;
  if (yes) void claimNow();
};

const markAsUnread = () => act((current) => markOneAsRead(screen, current.id, true), changed({ read: undefined }));

const followUpOpen = ref(false);
const chooseFollowUp = (day: string | undefined) => {
  followUpOpen.value = false;
  const timestamp = day && startOfDay(day);
  void act((current) => setFollowUp(screen, [current.id], timestamp), changed({ followUpDate: timestamp }));
};

// The note is an input field at once; Enter or leaving it saves.
const noteText = ref('');
watch(() => task.value?.id, () => { noteText.value = task.value?.note ?? ''; }, { immediate: true });
const saveNote = () => {
  const text = noteText.value;
  if (!task.value || text === (task.value.note ?? '')) return;
  void act((current) => writeNoteOfOne(screen, current.id, text), changed({ note: text || undefined }));
};

const proposeOpen = ref(false);
const query = ref('');
const hits = ref<Person[]>([]);
watch(query, async (typed) => {
  const found = await findPersons(typed).catch(() => []);
  if (typed === query.value) hits.value = found;
});
watch(proposeOpen, (open) => { if (!open) { query.value = ''; hits.value = []; } });
const proposeTo = (person: Person) => {
  proposeOpen.value = false;
  void act((current) => propose(screen, [current.id], person), changed({ candidateUsers: [...(task.value?.candidateUsers ?? []).filter((one) => one.id !== person.id), person] }));
};
</script>

<template>
  <div v-if="task" class="task-header-actions" data-testid="task-header-actions">
    <v-text-field
      v-model="noteText"
      class="note"
      density="compact"
      hide-details
      single-line
      :disabled="hasEnded"
      :aria-label="texts().noteLabel"
      :placeholder="texts().noteLabel"
      @keydown.enter="saveNote"
      @blur="saveNote"
    />
    <v-btn variant="text" size="small" :disabled="takesNoAssigning" @click="claimOrGiveBack">{{ isClaimedByMe ? texts().giveBack : texts().toolClaim }}</v-btn>
    <v-btn variant="text" size="small" :disabled="takesNoAssigning">
      {{ texts().toolPropose }}
      <v-menu v-model="proposeOpen" activator="parent" :close-on-content-click="false">
        <v-card class="details" min-width="280">
          <v-text-field v-model="query" :label="texts().searchPerson" density="compact" hide-details autofocus />
          <v-list v-if="hits.length > 0" density="compact">
            <v-list-item v-for="person in hits" :key="person.id" :title="person.display ?? person.id" :subtitle="person.email" @click="proposeTo(person)" />
          </v-list>
        </v-card>
      </v-menu>
    </v-btn>
    <v-btn variant="text" size="small" :disabled="hasEnded">
      {{ texts().toolFollowUp }}
      <v-menu v-model="followUpOpen" activator="parent" :close-on-content-click="false">
        <FollowUpForm @choose="chooseFollowUp" />
      </v-menu>
    </v-btn>
    <v-btn variant="text" size="small" @click="markAsUnread">{{ texts().toolMarkAsUnread }}</v-btn>
    <v-snackbar v-model="noticeShown" color="error">{{ notice }}</v-snackbar>
    <v-dialog v-model="askingClaimOfColleague" max-width="420" @update:model-value="answerQuestion(false)">
      <v-card>
        <v-card-text>{{ texts().askClaimOfColleague }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="answerQuestion(false)">{{ texts().no }}</v-btn>
          <v-btn variant="tonal" @click="answerQuestion(true)">{{ texts().yes }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.task-header-actions { display: flex; align-items: center; gap: var(--space-2); }
.note { width: 16rem; }
.details { padding: var(--space-2); }
</style>
