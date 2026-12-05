<script setup>
defineProps(['userTask', 'showNotification', 'language']);
const approved = { en: 'Loan approved', de: 'Darlehen genehmigt' };
</script>

<template>
  <section>
    <p>Amount: {{ userTask?.details?.amount ?? 'unknown' }}</p>
    <button type="button" @click="showNotification({ level: 'success', text: approved[language] ?? approved.en })">{{ language === 'de' ? 'Genehmigen' : 'Approve' }}</button>
  </section>
</template>
