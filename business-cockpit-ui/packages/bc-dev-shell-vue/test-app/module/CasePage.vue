<script setup lang="ts">
import { onMounted, ref } from 'vue';

const props = defineProps<{
  workflow: { title: Record<string, string>; getUserTasks: (activeOnly: boolean, limited: boolean) => Promise<{ title: Record<string, string> }[]> };
}>();

const userTasks = ref<{ title: Record<string, string> }[]>([]);
onMounted(async () => (userTasks.value = await props.workflow.getUserTasks(false, false)));
</script>

<template>
  <section>
    <h2 data-testid="form-heading">Case: {{ workflow.title.en }}</h2>
    <ul>
      <li v-for="userTask in userTasks" :key="userTask.title.en" data-testid="case-task">{{ userTask.title.en }}</li>
    </ul>
  </section>
</template>
