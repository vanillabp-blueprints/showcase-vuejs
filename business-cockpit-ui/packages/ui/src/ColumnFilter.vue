<script setup lang="ts">
import { mdiFilter, mdiFilterOutline } from '@mdi/js';
import { ref, watch } from 'vue';
import { texts } from './wording';

const props = defineProps<{ term: string }>();
const emit = defineEmits<{ filter: [term: string] }>();

const open = ref(false);
const typed = ref(props.term);

watch(open, (opened) => { if (opened) typed.value = props.term; });
watch(() => props.term, (term) => { typed.value = term; });

// On key up: the key down of Enter would close the menu and the key up would then land on the button, which opens it again.
const apply = () => {
  open.value = false;
  emit('filter', typed.value);
};
</script>

<template>
  <v-btn icon variant="text" size="x-small" :aria-label="texts().filterColumn">
    <!-- A button with content draws no icon of its own, so the icon is part of the content. -->
    <v-icon :icon="term ? mdiFilter : mdiFilterOutline" />
    <v-menu v-model="open" activator="parent" :close-on-content-click="false">
      <v-card class="filter-details" min-width="240">
        <v-text-field
          v-model="typed"
          :aria-label="texts().filterColumn"
          density="compact"
          hide-details
          autofocus
          clearable
          @keyup.enter="apply"
          @click:clear="typed = ''"
        />
      </v-card>
    </v-menu>
  </v-btn>
</template>

<style scoped>
.filter-details { padding: 8px; }
</style>
