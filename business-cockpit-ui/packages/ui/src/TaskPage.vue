<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import type { BcPageParts, BcUserTask, DrawnAreas } from '@acme/bc-module-host';
import { whyBarrierLiesOver } from './barrier';
import { showToast } from './cockpitOverlays';
import { isChangeOfOther } from './liveRows';
import { shortFormOf } from './userNames';
import { signedInUser } from './currentUser';
import { announceChangeOf, openTask } from './openTask';
import { moduleHost, registerLateModule } from './moduleHost';
import BarrierLayer from './BarrierLayer.vue';
import PartNote from './PartNote.vue';
import { pageBus, setUpPart } from './partElements';
import { canBeTriedAgain, needsReload, noteOfFailure } from './partFailure';
import { openTaskOf, readTask } from './taskActions';
import { whenServerReportsChange } from './taskChangeListeners';
import { withoutFirstReload } from './reloadOfStream';
import { openStreamNumber } from './updates';
import { texts } from './wording';

const props = defineProps<{ id: string }>();
const place = useTemplateRef<HTMLElement>('place');

// What the page shows instead of the form: it is loading, the module has no form, or a step failed.
const state = ref<'loading' | 'noForm' | 'drawn' | 'failed'>('loading');
// The step the page waits for: the task, the module's answer for the form, or the drawing of its web components.
const step = ref<'task' | 'ask' | 'draw'>('task');
const failure = ref<unknown>();
const failedTimes = ref(0);

const drawn: HTMLElement[] = [];
// The areas with a web component in them; only these get a barrier.
const areasDrawn = ref<string[]>([]);
let stopAnswering: (() => void)[] = [];

const clear = () => {
  stopAnswering.forEach((stop) => stop());
  stopAnswering = [];
  drawn.splice(0).forEach((element) => element.remove());
  areasDrawn.value = [];
  pageBus.clear();
};

const placeAreas = (workflowModuleId: string, areas: DrawnAreas) => {
  for (const [area, element] of Object.entries(areas)) {
    pageBus.join(area, element);
    stopAnswering.push(setUpPart(element, 'userTaskArea', workflowModuleId, { userTask: openTask.value as unknown as BcUserTask | undefined, currentUser: signedInUser.value, area }));
    place.value?.querySelector(`[data-area="${area}"]`)?.append(element);
    drawn.push(element);
    areasDrawn.value = [...areasDrawn.value, area];
  }
};

// The three steps of a part: the task loads, the module is asked for its form, the form is drawn.
const show = async (userTaskId: string) => {
  clear();
  state.value = 'loading';
  step.value = 'task';
  openTask.value = undefined;
  try {
    const task = await openTaskOf('all-tasks', userTaskId);
    openTask.value = task;
    announceChangeOf(task.id);
    step.value = 'ask';
    await registerLateModule(task.workflowModuleId);
    const parts = (await moduleHost.ask(task.workflowModuleId, 'UserTaskForm', task)) as BcPageParts | undefined;
    step.value = 'draw';
    const areas = parts && (await moduleHost.draw(task.workflowModuleId, parts));
    if (userTaskId !== props.id) return;
    if (!areas) {
      state.value = 'noForm';
      return;
    }
    state.value = 'drawn';
    placeAreas(task.workflowModuleId, areas);
  } catch (error) {
    if (userTaskId !== props.id) return;
    failure.value = error;
    failedTimes.value++;
    state.value = 'failed';
  }
};

const retry = () => void show(props.id);
const noteOf = (): string => (failure.value instanceof Error && 'code' in failure.value
  ? noteOfFailure(failure.value, openTask.value?.workflowModuleId ?? '', texts())
  : texts().taskNotLoaded);

watch(() => props.id, show, { immediate: true });

// A claim or another change of the task gives its web components the task again.
watch(openTask, (task) => drawn.forEach((element) => Object.assign(element, { userTask: task })));

// While the barrier lies over an area, its web component takes no click and no key press.
const whyBarrier = computed(() => whyBarrierLiesOver(openTask.value, signedInUser.value?.id));
const noteOfBarrier = computed(() => (whyBarrier.value === 'suspended' ? texts().barrierSuspended : texts().barrierClaim));
watch([whyBarrier, areasDrawn], () => drawn.forEach((element) => { element.inert = !!whyBarrier.value; }));

// The user who changed the task is named by the short form when the task knows that user, else by the user id.
const nameOfUser = (userId: string): string => {
  const task = openTask.value;
  const known = [task?.assignee, ...(task?.candidateUsers ?? [])].find((person) => person?.id === userId);
  return known ? shortFormOf(known) : userId;
};

// The server reports a change of the open task. The toast comes from the event alone; the task is read again,
// without marking it as read once more.
// A RELOAD of a stream which connected again may hide a change, so the page is read again; the first RELOAD of the stream open at the start is not.
const readsReload = withoutFirstReload(openStreamNumber());
const stopHearing = whenServerReportsChange(async (reported, stream) => {
  const id = props.id;
  const events = readsReload(reported, stream);
  const changes = events.filter((event) => (event.id === id && event.type === 'UPDATE') || event.type === 'RELOAD');
  if (changes.length === 0 || state.value !== 'drawn') return;
  const other = changes.find((event) => isChangeOfOther(event, signedInUser.value?.id));
  if (other) showToast({ level: 'info', sticky: true, text: texts().taskChangedBy.replace('{user}', nameOfUser(other.initiator ?? '')) });
  const task = await readTask('all-tasks', id).catch(() => undefined);
  if (task && id === props.id) openTask.value = task;
});

onBeforeUnmount(() => {
  stopHearing();
  clear();
  openTask.value = undefined;
});
</script>

<template>
  <div ref="place" class="task-page" data-testid="task-page">
    <v-progress-linear v-if="state === 'loading'" data-testid="loading-sign" :data-step="step" indeterminate :aria-label="texts().loading" />
    <PartNote
      v-else-if="state === 'failed'"
      :note="noteOf()"
      :can-try-again="canBeTriedAgain(failure)"
      :failed-times="failedTimes"
      :must-reload="needsReload(failure)"
      @retry="retry"
    />
    <p v-else-if="state === 'noForm'" data-testid="no-form" class="no-form">{{ texts().taskHasNoForm }}</p>
    <div data-area="all" class="area all">
      <BarrierLayer v-if="whyBarrier && areasDrawn.includes('all')" :note="noteOfBarrier" />
    </div>
    <div data-area="body" class="area body">
      <BarrierLayer v-if="whyBarrier && areasDrawn.includes('body')" :note="noteOfBarrier" />
    </div>
    <div class="column">
      <div data-area="information" class="area information">
        <BarrierLayer v-if="whyBarrier && areasDrawn.includes('information')" :note="noteOfBarrier" />
      </div>
      <div data-area="actions" class="area actions">
        <BarrierLayer v-if="whyBarrier && areasDrawn.includes('actions')" :note="noteOfBarrier" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.task-page { display: flex; gap: var(--space-4); padding: var(--space-4); height: calc(100vh - 64px); box-sizing: border-box; }
.area:empty, .column:not(:has(.area > *)) { display: none; }
.area { display: grid; align-content: start; overflow: auto; min-height: 0; }
.area > :deep(*) { grid-area: 1 / 1; min-width: 0; }
.all, .body { flex: 1; }
.column { display: flex; flex-direction: column; width: 24rem; max-width: 40%; }
.information { flex: 1; }
.no-form { margin: 0; }
</style>
