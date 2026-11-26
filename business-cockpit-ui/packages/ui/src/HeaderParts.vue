<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, useTemplateRef } from 'vue';
import { answerRequests, type BcPageParts, type DrawnAreas } from '@acme/bc-module-host';
import { cockpitActions } from './cockpitActions';
import type { User } from './generated/official-gui-api';
import { moduleHost, registerTheModules } from './moduleHost';
import PartNote from './PartNote.vue';
import { canBeTriedAgain, noteOfFailure } from './partFailure';
import { language, texts } from './wording';

const props = defineProps<{ user: User }>();
const place = useTemplateRef<HTMLElement>('place');
const stopAnswering: (() => void)[] = [];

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

const placeDrawn = (drawn: DrawnAreas | undefined) => {
  for (const element of Object.values(drawn ?? {})) {
    Object.assign(element, { language: language.value, currentUser: props.user });
    stopAnswering.push(answerRequests(element, cockpitActions));
    place.value?.append(element);
  }
};

const drawPart = (key: string, workflowModuleId: string, parts: BcPageParts) =>
  run('draw', key, workflowModuleId, () =>
    moduleHost.canDrawAtOnce(workflowModuleId, parts)
      ? placeDrawn(moduleHost.drawAtOnce(workflowModuleId, parts))
      : moduleHost.draw(workflowModuleId, parts).then(placeDrawn),
  );

const askModule = (workflowModuleId: string) =>
  run('ask', workflowModuleId, workflowModuleId, async () => {
    const answer = (await moduleHost.ask(workflowModuleId, 'Header', props.user)) as BcPageParts[] | undefined;
    answer?.forEach((parts, index) => void drawPart(`${workflowModuleId}/${index}`, workflowModuleId, parts));
  });

onMounted(async () => {
  await registerTheModules().catch((error: Error) => console.error(error.message));
  moduleHost.registeredIds().forEach((workflowModuleId) => void askModule(workflowModuleId));
});
onBeforeUnmount(() => stopAnswering.forEach((stop) => stop()));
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
