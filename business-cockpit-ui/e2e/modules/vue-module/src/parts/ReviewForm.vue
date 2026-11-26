<script setup>
import { ref } from 'vue';

const props = defineProps(['userTask', 'area', 'language', 'currentUser', 'sendTo', 'receiveMessage']);
const received = ref([]);
const subscription = ref();

const listen = () => {
  subscription.value = props.receiveMessage((message, from) => received.value.push(`${from}: ${message}`));
};
const stopListening = async () => {
  await subscription.value.unsubscribe();
  subscription.value = undefined;
};
</script>

<template>
  <section>
    <p>Area: {{ area }}</p>
    <template v-if="area === 'body'">
      <button type="button" @click="sendTo('information', 'hello')">Send hello</button>
      <p v-for="line in 120" :key="line">Line {{ line }}</p>
    </template>
    <template v-else-if="area === 'information'">
      <p>Task: {{ userTask?.id }}</p>
      <p>Language: {{ language }}</p>
      <p>User: {{ currentUser?.id }}</p>
      <button v-if="!subscription" type="button" @click="listen">Listen</button>
      <template v-else>
        <p>Listening</p>
        <button type="button" @click="stopListening">Stop listening</button>
      </template>
      <p>Messages: {{ received.length }}</p>
      <p v-for="(text, index) in received" :key="index">{{ text }}</p>
    </template>
    <button v-else type="button" @click="sendTo('information', 'from actions')">Send to information</button>
  </section>
</template>
