<!--
  The data of the loan request, as the module gives them: who, how much, where it stands. The
  score and the risk class are there once they are known.
-->
<script setup lang="ts">
import { computed } from 'vue';
import type { CaseDocument, LoanRequestCase } from '@gui-client';
import type { CaseTexts } from '@shared';

const props = defineProps<{ loaded: LoanRequestCase; texts: CaseTexts; language: string }>();

const locale = computed(() => (props.language === 'de' ? 'de-DE' : 'en-GB'));
const text = (value: { en: string; de: string }) => (props.language === 'de' ? value.de : value.en);
/** What the check decided about a document, with the reason and the note of a rejection. */
const resultOf = (document: CaseDocument) => {
  if (!document.decision) return props.texts.notChecked;
  if (document.decision === 'ACCEPT') return props.texts.accepted;
  const reason = document.reason ? props.texts.reasons[document.reason] ?? document.reason : '';
  return [props.texts.rejected, reason, document.note].filter(Boolean).join(', ');
};
const amount = computed(() => `${new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(props.loaded.amount)} EUR`);
const promisedAnswerDate = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(`${props.loaded.promisedAnswerDate}T12:00:00`)));
</script>

<template>
  <section data-testid="case-details">
    <h2>{{ texts.details }}</h2>
    <dl>
      <dt>{{ texts.loanRequest }}</dt>
      <dd data-testid="case-number">{{ loaded.loanRequestNumber }}</dd>
      <dt>{{ texts.customer }}</dt>
      <dd data-testid="case-customer">{{ loaded.customerName }}</dd>
      <dt>{{ texts.customerNumber }}</dt>
      <dd data-testid="case-customer-number">{{ loaded.customerNumber }}</dd>
      <dt>{{ texts.phone }}</dt>
      <dd data-testid="case-phone">{{ loaded.customerPhone }}</dd>
      <dt>{{ texts.advisor }}</dt>
      <dd data-testid="case-advisor">{{ loaded.advisor }}</dd>
      <dt>{{ texts.amount }}</dt>
      <dd data-testid="case-amount">{{ amount }}</dd>
      <dt>{{ texts.term }}</dt>
      <dd data-testid="case-term">{{ loaded.termMonths }} {{ texts.months }}</dd>
      <dt>{{ texts.purpose }}</dt>
      <dd data-testid="case-purpose">{{ loaded.purpose }}</dd>
      <dt>{{ texts.status }}</dt>
      <dd data-testid="case-status">{{ text(loaded.status) }}</dd>
      <dt>{{ texts.promisedAnswerDate }}</dt>
      <dd data-testid="case-promised-answer-date">{{ promisedAnswerDate }}</dd>
      <template v-if="loaded.creditScore !== undefined && loaded.creditScore !== null">
        <dt>{{ texts.creditScore }}</dt>
        <dd data-testid="case-credit-score">{{ loaded.creditScore }}</dd>
      </template>
      <template v-if="loaded.riskClass">
        <dt>{{ texts.riskClass }}</dt>
        <dd data-testid="case-risk-class">{{ text(loaded.riskClass) }}</dd>
      </template>
    </dl>
    <h3>{{ texts.documents }}</h3>
    <table v-if="loaded.documents.length" data-testid="case-documents">
      <thead>
        <tr><th>{{ texts.documentType }}</th><th>{{ texts.archiveReference }}</th><th>{{ texts.result }}</th></tr>
      </thead>
      <tbody>
        <tr v-for="document in loaded.documents" :key="document.archiveReference" data-testid="case-document">
          <td>{{ texts.documentTypes[document.documentType] ?? document.documentType }}</td>
          <td>{{ document.archiveReference }}</td>
          <td data-testid="case-document-result">{{ resultOf(document) }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
