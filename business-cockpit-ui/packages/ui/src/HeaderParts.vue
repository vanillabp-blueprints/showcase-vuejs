<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, useTemplateRef } from 'vue';
import type { BcPageParts, DrawnAreas } from '@acme/bc-module-host';
import type { User } from './generated/official-gui-api';
import { moduleHost, onNewBuildOfModule, registerTheModules } from './moduleHost';
import PartNote from './PartNote.vue';
import { setUpPart } from './partElements';
import { canBeTriedAgain, needsReload, noteOfFailure } from './partFailure';
import { texts } from './wording';

const props = defineProps<{ user: User }>();
const place = useTemplateRef<HTMLElement>('place');
const stopAnswering: (() => void)[] = [];
const drawnOfModule = new Map<string, HTMLElement[]>();

// Ask and draw have their own state: a step is loading, or failed, or it is not listed any more.
type Step = { kind: 'ask' | 'draw'; workflowModuleId: string; failure?: unknown; failedTimes: number; retry: () => void };
const steps = reactive(new Map<string, Step>());

// A step which needs no waiting shows no loading state: its work answers at once instead of with a promise.
const run = async (kind: Step['kind'], key: string, workflowModuleId: string, work: () => Promise<void> | void): Promise<void> => {
  const failedTimes = steps.get(key)?.failedTimes ?? 0;
  const retry = () => void run(kind, key, workflowModuleId, work);
  try {
    const pending = work();
    if (pending) {
      steps.set(key, { kind, workflowModuleId, failedTimes, retry });
      await pending;
    }
    steps.delete(key);
  } catch (failure) {
    steps.set(key, { kind, workflowModuleId, failure, failedTimes: failedTimes + 1, retry });
  }
};

const placeDrawn = (workflowModuleId: string, drawn: DrawnAreas | undefined) => {
  for (const element of Object.values(drawn ?? {})) {
    drawnOfModule.set(workflowModuleId, [...(drawnOfModule.get(workflowModuleId) ?? []), element]);
    stopAnswering.push(setUpPart(element, 'other', workflowModuleId, { currentUser: props.user }));
    place.value?.append(element);
  }
};

const drawPart = (key: string, workflowModuleId: string, parts: BcPageParts) =>
  run('draw', key, workflowModuleId, () =>
    moduleHost.canDrawAtOnce(workflowModuleId, parts)
      ? placeDrawn(workflowModuleId, moduleHost.drawAtOnce(workflowModuleId, parts))
      : moduleHost.draw(workflowModuleId, parts).then((drawn) => placeDrawn(workflowModuleId, drawn)),
  );

const askModule = (workflowModuleId: string) =>
  run('ask', workflowModuleId, workflowModuleId, async () => {
    const answer = (await moduleHost.ask(workflowModuleId, 'Header', props.user)) as BcPageParts[] | undefined;
    answer?.forEach((parts, index) => void drawPart(`${workflowModuleId}/${index}`, workflowModuleId, parts));
  });

// A module deployed again: its parts of the header are asked and drawn again, the old ones go.
const askAgain = (workflowModuleId: string) => {
  drawnOfModule.get(workflowModuleId)?.forEach((element) => element.remove());
  drawnOfModule.delete(workflowModuleId);
  for (const key of steps.keys()) if (key.startsWith(`${workflowModuleId}/`)) steps.delete(key);
  void askModule(workflowModuleId);
};

let stopListening = () => {};
onMounted(async () => {
  stopListening = onNewBuildOfModule(askAgain);
  // The browser breaks off a request when the page is left, which is no failure of the registry.
  let leaving = false;
  addEventListener('pagehide', () => { leaving = true; });
  await registerTheModules().catch((error: Error) => { if (!leaving) console.error(error.message); });
  moduleHost.registeredIds().forEach((workflowModuleId) => void askModule(workflowModuleId));
});
onBeforeUnmount(() => {
  stopListening();
  stopAnswering.forEach((stop) => stop());
});
</script>

<template>
  <div class="header-parts">
    <div ref="place" data-testid="header-parts" class="header-parts" />
    <template v-for="[key, step] in steps" :key="key">
      <PartNote
        v-if="step.failure !== undefined"
        :note="noteOfFailure(step.failure, step.workflowModuleId, texts())"
        :can-try-again="canBeTriedAgain(step.failure)"
        :failed-times="step.failedTimes"
        :must-reload="needsReload(step.failure)"
        @retry="step.retry"
      />
      <v-progress-circular v-else data-testid="part-loading" :data-step="step.kind" indeterminate size="16" width="2" :aria-label="texts().loading" />
    </template>
  </div>
</template>

<style scoped>
.header-parts {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
</style>
