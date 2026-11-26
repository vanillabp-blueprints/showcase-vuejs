<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, useTemplateRef } from 'vue';
import { answerRequests, type BcPageParts } from '@acme/bc-module-host';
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
type Step = { workflowModuleId: string; failure?: unknown; failedTimes: number; retry: () => void };
const steps = reactive(new Map<string, Step>());

const run = async (key: string, workflowModuleId: string, work: () => Promise<void>): Promise<void> => {
  const failedTimes = steps.get(key)?.failedTimes ?? 0;
  const retry = () => void run(key, workflowModuleId, work);
  steps.set(key, { workflowModuleId, failedTimes, retry });
  try {
    await work();
    steps.delete(key);
  } catch (failure) {
    steps.set(key, { workflowModuleId, failure, failedTimes: failedTimes + 1, retry });
  }
};

const drawPart = (key: string, workflowModuleId: string, parts: BcPageParts) =>
  run(key, workflowModuleId, async () => {
    const drawn = await moduleHost.draw(workflowModuleId, parts);
    for (const element of Object.values(drawn ?? {})) {
      Object.assign(element, { language: language.value, currentUser: props.user });
      stopAnswering.push(answerRequests(element, cockpitActions));
      place.value?.append(element);
    }
  });

const askModule = (workflowModuleId: string) =>
  run(workflowModuleId, workflowModuleId, async () => {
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
      <v-progress-circular v-else data-testid="part-loading" indeterminate size="16" width="2" :aria-label="texts().loading" />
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
