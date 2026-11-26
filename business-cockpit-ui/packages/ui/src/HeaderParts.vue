<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { answerRequests, type BcPageParts } from '@acme/bc-module-host';
import { cockpitActions } from './cockpitActions';
import type { User } from './generated/official-gui-api';
import { moduleHost, registerTheModules } from './moduleHost';
import { language } from './wording';

const props = defineProps<{ user: User }>();
const place = useTemplateRef<HTMLElement>('place');
const stopAnswering: (() => void)[] = [];

const drawHeaderParts = async (): Promise<void> => {
  await registerTheModules();
  const answers = await moduleHost.askAll('Header', props.user);
  for (const { workflowModuleId, answer } of answers) {
    for (const parts of answer as BcPageParts[]) {
      const drawn = await moduleHost.draw(workflowModuleId, parts);
      for (const element of Object.values(drawn ?? {})) {
        Object.assign(element, { language: language.value, currentUser: props.user });
        stopAnswering.push(answerRequests(element, cockpitActions));
        place.value?.append(element);
      }
    }
  }
};

// A part which cannot be drawn is a matter for the author of its module; the header stays as it is.
onMounted(() => drawHeaderParts().catch((error: Error) => console.error(error.message)));
onBeforeUnmount(() => stopAnswering.forEach((stop) => stop()));
</script>

<template>
  <div ref="place" data-testid="header-parts" class="header-parts" />
</template>

<style scoped>
.header-parts {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
</style>
