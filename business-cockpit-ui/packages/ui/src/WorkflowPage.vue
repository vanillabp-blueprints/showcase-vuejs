<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type { BcPageParts, BcWorkflow, DrawnAreas } from '@acme/bc-module-host';
import { whenServerReportsCaseChange } from './openCaseChanges';
import { withoutFirstReload } from './reloadOfStream';
import { openStreamNumber } from './updates';
import { signedInUser } from './currentUser';
import { isChangeOfOther } from './liveRows';
import { showToast } from './cockpitOverlays';
import { moduleHost, registerLateModule } from './moduleHost';
import { openWorkflow } from './openWorkflow';
import PartNote from './PartNote.vue';
import { pageBus, setUpPart } from './partElements';
import { canBeTriedAgain, needsReload, noteOfFailure } from './partFailure';
import { readWorkflow } from './taskActions';
import { texts } from './wording';

const props = defineProps<{ id: string }>();
const place = useTemplateRef<HTMLElement>('place');

// What the page shows instead of the web components: it is loading, the module has no page, or a step failed.
const state = ref<'loading' | 'noPage' | 'drawn' | 'failed'>('loading');
// The step the page waits for: the case, the module's answer for the page, or the drawing of its web components.
const step = ref<'workflow' | 'ask' | 'draw'>('workflow');
const failure = ref<unknown>();
const failedTimes = ref(0);

const drawn: HTMLElement[] = [];
let stopAnswering: (() => void)[] = [];

const clear = () => {
  stopAnswering.forEach((stop) => stop());
  stopAnswering = [];
  drawn.splice(0).forEach((element) => element.remove());
  pageBus.clear();
};

const placeAreas = (workflowModuleId: string, areas: DrawnAreas) => {
  for (const [area, element] of Object.entries(areas)) {
    pageBus.join(area, element);
    stopAnswering.push(setUpPart(element, 'workflowArea', workflowModuleId, { workflow: openWorkflow.value as unknown as BcWorkflow | undefined, currentUser: signedInUser.value, area }));
    place.value?.querySelector(`[data-area="${area}"]`)?.append(element);
    drawn.push(element);
  }
};

// The three steps of a part: the case loads, the module is asked for its page, the page is drawn.
const show = async (workflowId: string) => {
  clear();
  state.value = 'loading';
  step.value = 'workflow';
  openWorkflow.value = undefined;
  try {
    const workflow = await readWorkflow(workflowId);
    openWorkflow.value = workflow;
    step.value = 'ask';
    await registerLateModule(workflow.workflowModuleId);
    const parts = (await moduleHost.ask(workflow.workflowModuleId, 'WorkflowPage', workflow)) as BcPageParts | undefined;
    step.value = 'draw';
    const areas = parts && (await moduleHost.draw(workflow.workflowModuleId, parts));
    if (workflowId !== props.id) return;
    if (!areas) {
      state.value = 'noPage';
      return;
    }
    state.value = 'drawn';
    placeAreas(workflow.workflowModuleId, areas);
  } catch (error) {
    if (workflowId !== props.id) return;
    failure.value = error;
    failedTimes.value++;
    state.value = 'failed';
  }
};

const retry = () => void show(props.id);
const noteOf = (): string => (failure.value instanceof Error && 'code' in failure.value
  ? noteOfFailure(failure.value, openWorkflow.value?.workflowModuleId ?? '', texts())
  : texts().caseNotLoaded);

watch(() => props.id, show, { immediate: true });

// A change of the case gives its web components the case again.
watch(openWorkflow, (workflow) => drawn.forEach((element) => Object.assign(element, { workflow })));

// The server reports a change of the open case: it is read again, and the user hears of a change by somebody else.
// A RELOAD of a stream which connected again may hide a change, so the page is read again; the first RELOAD of the stream open at the start is not.
const readsReload = withoutFirstReload(openStreamNumber());
const stopHearing = whenServerReportsCaseChange(async (reported, stream) => {
  const id = props.id;
  const events = readsReload(reported, stream);
  const changes = events.filter((event) => (event.id === id && event.type === 'UPDATE') || event.type === 'RELOAD');
  if (changes.length === 0 || state.value !== 'drawn') return;
  const workflow = await readWorkflow(id).catch(() => undefined);
  if (!workflow || id !== props.id) return;
  openWorkflow.value = workflow;
  const other = changes.find((event) => isChangeOfOther(event, signedInUser.value?.id));
  if (other) showToast({ level: 'info', sticky: true, text: texts().caseChangedBy.replace('{user}', other.initiator ?? '') });
});

onBeforeUnmount(() => {
  stopHearing();
  clear();
  openWorkflow.value = undefined;
});
</script>

<template>
  <div ref="place" class="case-page" data-testid="case-page">
    <v-progress-linear v-if="state === 'loading'" data-testid="loading-sign" :data-step="step" indeterminate :aria-label="texts().loading" />
    <PartNote
      v-else-if="state === 'failed'"
      :note="noteOf()"
      :can-try-again="canBeTriedAgain(failure)"
      :failed-times="failedTimes"
      :must-reload="needsReload(failure)"
      @retry="retry"
    />
    <p v-else-if="state === 'noPage'" data-testid="no-form" class="no-page">{{ texts().caseHasNoPage }}</p>
    <div data-area="all" class="area all" />
    <div data-area="body" class="area body" />
    <div class="column">
      <div data-area="information" class="area information" />
      <div data-area="actions" class="area actions" />
    </div>
  </div>
</template>

<style scoped>
.case-page { display: flex; gap: var(--space-4); padding: var(--space-4); height: calc(100vh - 64px); box-sizing: border-box; }
.area:empty, .column:not(:has(.area > *)) { display: none; }
.area { display: grid; align-content: start; overflow: auto; min-height: 0; }
.area > :deep(*) { grid-area: 1 / 1; min-width: 0; }
.all, .body { flex: 1; }
.column { display: flex; flex-direction: column; width: 24rem; max-width: 40%; }
.information { flex: 1; }
.no-page { margin: 0; }
</style>
