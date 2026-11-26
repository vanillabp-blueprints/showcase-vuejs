<script setup>
defineProps(['workflow', 'area']);
</script>

<template>
  <p v-if="area === 'actions'">No action</p>
  <p v-else-if="area === 'information'">Applicant: {{ workflow?.details?.applicant }}</p>
  <p v-else>Loan of {{ workflow?.details?.applicant ?? 'nobody' }}</p>
</template>
