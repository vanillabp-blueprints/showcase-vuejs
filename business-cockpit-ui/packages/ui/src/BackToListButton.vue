<script setup lang="ts">
import { mdiFormatListBulleted } from '@mdi/js';
import { onBeforeUnmount, ref, watch } from 'vue';
import { signedInUser } from './currentUser';
import { openTask } from './openTask';
import { router } from './router';
import { addressOf } from './addresses';
import { backToTheList, mayLoseInput, stopWarningWhenLeaving, warnWhenLeaving } from './taskTab';
import { texts } from './wording';

const asking = ref(false);
const listIsElsewhere = ref(false);

const needsQuestion = (): boolean => mayLoseInput(openTask.value, signedInUser.value);

// Closing the tab warns under the same condition as the question.
watch(needsQuestion, (warn) => (warn ? warnWhenLeaving() : stopWarningWhenLeaving()), { immediate: true });
onBeforeUnmount(stopWarningWhenLeaving);

// Runs in the click of this button or of the confirm button, so the browser lets the list come to the front.
const leave = async () => {
  asking.value = false;
  const outcome = await backToTheList(() => (listIsElsewhere.value = true));
  if (outcome === 'showListHere') await router.push(addressOf('all-tasks'));
};

const click = () => (needsQuestion() ? (asking.value = true) : leave());
</script>

<template>
  <v-btn data-testid="back-to-list" color="error" variant="flat" :icon="mdiFormatListBulleted" :aria-label="texts().backToList" :title="texts().backToList" @click="click" />
  <v-dialog v-model="asking" max-width="480" data-testid="leave-dialog">
    <v-card :title="texts().backToList" :text="texts().inputMayBeLost">
      <v-card-actions>
        <v-spacer />
        <v-btn data-testid="stay-button" variant="text" @click="asking = false">{{ texts().stay }}</v-btn>
        <v-btn data-testid="leave-button" color="error" variant="flat" @click="leave">{{ texts().leave }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
  <v-snackbar :model-value="listIsElsewhere" data-testid="list-elsewhere-hint" :timeout="-1" @update:model-value="listIsElsewhere = false">
    {{ texts().listIsElsewhere }}
  </v-snackbar>
</template>
