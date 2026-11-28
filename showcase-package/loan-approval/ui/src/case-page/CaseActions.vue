<!--
  The actions on the whole case. The module says which of them the user may do ('allowedActions'),
  and the page shows exactly those. "Change advisor" opens a small form for the user name of the
  new advisor, "Register missing documents" a form with one row per document. The module checks everything again: the page decides what a user sees, the module
  what a user may do. A refusal is shown as text and the case is loaded again, because it may have
  moved on meanwhile.
-->
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';
import { loanApproval, ResponseError, type LoanRequestCase } from '@gui-client';
import type { CaseTexts } from '@shared';
import RegisterDocuments from './RegisterDocuments.vue';
import { problemOf, type CaseProblem } from './use-case.ts';

const props = defineProps<{
  loaded: LoanRequestCase;
  texts: CaseTexts;
  showNotification: BcElementProps['showNotification'];
}>();
const emit = defineEmits<{ changed: []; refused: [] }>();

const changing = ref(false);
const registering = ref(false);
const advisor = ref('');
const running = ref(false);
const problem = ref<CaseProblem>();
const missing = ref<'MISSING' | 'SAME'>();

const canChangeAdvisor = computed(() => props.loaded.allowedActions.includes('CHANGE_ADVISOR'));
const canRegisterDocuments = computed(() => props.loaded.allowedActions.includes('REGISTER_MISSING_DOCUMENTS'));

function documentsRegistered() {
  registering.value = false;
  emit('changed');
}

function open() {
  advisor.value = '';
  problem.value = undefined;
  missing.value = undefined;
  changing.value = true;
}

async function change() {
  running.value = true;
  problem.value = undefined;
  missing.value = undefined;
  try {
    await loanApproval.changeAdvisor({ loanRequestNumber: props.loaded.loanRequestNumber, changeAdvisorInput: { advisor: advisor.value } });
    changing.value = false;
    // A cockpit which cannot show notifications refuses. The page says it anyway.
    props.showNotification({ level: 'success', text: props.texts.changedNotification }).catch(() => {});
    emit('changed');
  } catch (error) {
    if (error instanceof ResponseError && error.response.status === 400) {
      const problems = (error.body as { problems?: { code: 'MISSING' | 'SAME' }[] } | undefined)?.problems;
      missing.value = problems?.[0]?.code ?? 'MISSING';
    } else {
      problem.value = problemOf(error);
      changing.value = false;
      emit('refused');
    }
  } finally {
    running.value = false;
  }
}
</script>

<template>
  <section data-testid="case-actions">
    <h2>{{ texts.actions }}</h2>
    <p v-if="!canChangeAdvisor && !canRegisterDocuments" class="hint" data-testid="no-actions">{{ texts.noActions }}</p>
    <div v-if="(canChangeAdvisor && !changing) || (canRegisterDocuments && !registering)" class="buttons">
      <button v-if="canChangeAdvisor && !changing" type="button" data-testid="change-advisor" @click="open">{{ texts.changeAdvisor }}</button>
      <button v-if="canRegisterDocuments && !registering" type="button" data-testid="register-documents" @click="registering = true">{{ texts.registerMissingDocuments }}</button>
    </div>
    <RegisterDocuments
      v-if="canRegisterDocuments && registering"
      :loan-request-number="loaded.loanRequestNumber"
      :texts="texts"
      :show-notification="props.showNotification"
      @registered="documentsRegistered"
      @refused="registering = false; emit('refused')"
      @cancel="registering = false"
    />
    <form v-if="changing" data-testid="change-advisor-form" @submit.prevent="change">
      <label>
        {{ texts.newAdvisor }}
        <input v-model="advisor" data-testid="new-advisor" :aria-invalid="missing !== undefined" :disabled="running" autocomplete="off" />
        <span class="hint">{{ texts.newAdvisorHint }}</span>
        <span v-if="missing" class="problem" role="alert" data-testid="new-advisor-problem">{{ texts.problems[missing] }}</span>
      </label>
      <div class="buttons">
        <button type="button" data-testid="change-advisor-cancel" :disabled="running" @click="changing = false">{{ texts.cancel }}</button>
        <button type="submit" class="primary" data-testid="change-advisor-submit" :disabled="running">{{ texts.change }}</button>
      </div>
    </form>
    <p v-if="problem" class="problem" role="alert" :data-testid="`case-problem-${problem}`">{{ texts[problem] }}</p>
  </section>
</template>
