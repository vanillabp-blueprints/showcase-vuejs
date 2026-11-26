<script setup lang="ts">
import { ref, watch } from 'vue';
import { openWorkflow } from './openWorkflow';
import { writeNoteOfOne } from './taskActions';
import { texts } from './wording';

// The only action on a case in the header is its note; it is an input field at once, Enter or leaving it saves.
const noteText = ref('');
const notice = ref<string>();
const noticeShown = ref(false);
watch(() => openWorkflow.value?.id, () => { noteText.value = openWorkflow.value?.note ?? ''; }, { immediate: true });

const saveNote = async () => {
  const workflow = openWorkflow.value;
  const text = noteText.value;
  if (!workflow || text === (workflow.note ?? '')) return;
  try {
    await writeNoteOfOne('cases', workflow.id, text);
    openWorkflow.value = { ...workflow, note: text || undefined };
  } catch {
    notice.value = texts().actionFailed;
    noticeShown.value = true;
    noteText.value = workflow.note ?? '';
  }
};
</script>

<template>
  <div v-if="openWorkflow" class="workflow-header-actions" data-testid="workflow-header-actions">
    <v-text-field
      v-model="noteText"
      class="note"
      density="compact"
      hide-details
      single-line
      :disabled="!!openWorkflow.endedAt"
      :aria-label="texts().noteLabel"
      :placeholder="texts().noteLabel"
      @keydown.enter="saveNote"
      @blur="saveNote"
    />
    <v-snackbar v-model="noticeShown" color="error">{{ notice }}</v-snackbar>
  </div>
</template>

<style scoped>
.workflow-header-actions { display: flex; align-items: center; gap: var(--space-2); }
.note { width: 16rem; }
</style>
