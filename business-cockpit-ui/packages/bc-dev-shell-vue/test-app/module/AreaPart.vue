<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import type { BcElementProps } from '@acme/bc-module-kit';

const props = defineProps<{ area: string; sendTo: BcElementProps['sendTo']; receiveMessage: BcElementProps['receiveMessage'] }>();

const received = ref('');
const failure = ref('');
const subscription = props.receiveMessage((message) => (received.value = String(message)));
onBeforeUnmount(() => subscription.unsubscribe());

const sendNowhere = () => props.sendTo('all', 'lost').catch((error: Error) => (failure.value = error.message));
</script>

<template>
  <div>
    <p data-testid="area-part">Area {{ area }}</p>
    <button data-testid="send" @click="sendTo('information', 'ping from body')">Send</button>
    <button data-testid="send-nowhere" @click="sendNowhere">Send nowhere</button>
    <p data-testid="received">{{ received }}</p>
    <p data-testid="send-failure">{{ failure }}</p>
  </div>
</template>
