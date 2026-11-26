<script setup>
defineProps(['userTask', 'showNotification']);
</script>

<template>
  <section>
    <p>Amount: {{ userTask?.details?.amount ?? 'unknown' }}</p>
    <button type="button" @click="showNotification({ level: 'success', text: 'Loan approved' })">Approve</button>
  </section>
</template>
