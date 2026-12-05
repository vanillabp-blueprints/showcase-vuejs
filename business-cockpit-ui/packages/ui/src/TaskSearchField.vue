<script setup lang="ts">
import { ref, watch } from 'vue';
import type { SearchQuery } from './generated/official-gui-api';
import type { ListScreen } from './primaryFilters';
import { fetchSuggestions } from './taskListFetch';
import { texts } from './wording';

const props = defineProps<{ screen: ListScreen; text: string; filters: SearchQuery[] }>();
const emit = defineEmits<{ search: [text: string] }>();

const minimumLength = 3;
const pauseInMilliseconds = 300;

const typed = ref(props.text);
const suggestions = ref<string[]>([]);
let pause: ReturnType<typeof setTimeout> | undefined;

// What the list holds as its search shows in the field, also after a reset.
watch(() => props.text, (text) => { typed.value = text; });

// Typing asks the server for suggestions after a pause; an answer to an older input is dropped.
watch(typed, (input) => {
  clearTimeout(pause);
  suggestions.value = [];
  if (input.length < minimumLength || input === props.text) return;
  pause = setTimeout(async () => {
    const words = await fetchSuggestions(props.screen, input, props.filters).catch(() => []);
    if (input === typed.value) suggestions.value = words;
  }, pauseInMilliseconds);
});

// A click takes a suggestion, the Enter key takes the input; the x button takes the empty input.
const take = (input: string | null) => {
  clearTimeout(pause);
  suggestions.value = [];
  typed.value = input ?? '';
  emit('search', typed.value);
};
</script>

<template>
  <v-text-field
    v-model="typed"
    class="search-field"
    :label="texts().search"
    :clear-icon-label="texts().clearSearch"
    density="compact"
    variant="outlined"
    hide-details
    clearable
    @keydown.enter="take(typed)"
    @click:clear="take(null)"
  >
    <v-menu :model-value="suggestions.length > 0" activator="parent" :open-on-click="false" :open-on-focus="false" :close-on-content-click="false" :scrim="false" no-click-animation>
      <v-list density="compact" role="listbox">
        <v-list-item v-for="word in suggestions" :key="word" role="option" :title="word" @click="take(word)" />
      </v-list>
    </v-menu>
  </v-text-field>
</template>

<style scoped>
.search-field { flex: 1; min-width: 160px; }
</style>
