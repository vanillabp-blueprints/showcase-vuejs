<!--
  The data of the credit check, as the module gives them: who is checked, who asked for which case,
  and the score with where it comes from. The agency reference and the score are there once they
  are known. The page has no actions.
-->
<script setup lang="ts">
import { computed } from 'vue';
import type { CreditCheckCase } from '@gui-client';
import type { CreditCheckTexts } from '@shared';

const props = defineProps<{ loaded: CreditCheckCase; texts: CreditCheckTexts; language: string }>();

const text = (value: { en: string; de: string }) => (props.language === 'de' ? value.de : value.en);
const hasScore = computed(() => props.loaded.score !== undefined && props.loaded.score !== null);
</script>

<template>
  <section data-testid="credit-check-details">
    <h2>{{ texts.details }}</h2>
    <dl>
      <dt>{{ texts.creditCheck }}</dt>
      <dd data-testid="credit-check-number">{{ loaded.creditCheckNumber }}</dd>
      <dt>{{ texts.customer }}</dt>
      <dd data-testid="credit-check-customer">{{ loaded.customerName }}</dd>
      <dt>{{ texts.customerNumber }}</dt>
      <dd data-testid="credit-check-customer-number">{{ loaded.customerNumber }}</dd>
      <dt>{{ texts.askedBy }}</dt>
      <dd data-testid="credit-check-asked-by">{{ texts.askedByKinds[loaded.askedBy] ?? loaded.askedBy }}</dd>
      <dt>{{ texts.askingCase }}</dt>
      <dd data-testid="credit-check-asking-case">{{ loaded.askingCaseNumber }}</dd>
      <dt>{{ texts.status }}</dt>
      <dd data-testid="credit-check-status">{{ text(loaded.status) }}</dd>
      <dt>{{ texts.agencyReference }}</dt>
      <dd data-testid="credit-check-agency-reference">{{ loaded.agencyReference ?? texts.none }}</dd>
      <dt>{{ texts.score }}</dt>
      <dd data-testid="credit-check-score">{{ hasScore ? loaded.score : texts.none }}</dd>
      <template v-if="loaded.scoreSource">
        <dt>{{ texts.scoreSource }}</dt>
        <dd data-testid="credit-check-score-source">{{ texts.scoreSources[loaded.scoreSource] ?? loaded.scoreSource }}</dd>
      </template>
      <template v-if="loaded.ratedBy">
        <dt>{{ texts.ratedBy }}</dt>
        <dd data-testid="credit-check-rated-by">{{ loaded.ratedBy }}</dd>
      </template>
    </dl>
    <p class="hint" data-testid="credit-check-no-actions">{{ texts.noActions }}</p>
  </section>
</template>
