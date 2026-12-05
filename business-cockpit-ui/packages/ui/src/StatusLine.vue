<script setup lang="ts">
import { ref } from 'vue';
import { askForTheCountOfClosedTasks, countsOfPrimaryFilters } from './counts';
import { numberFormatterOf } from './formatting';
import { noticeOfCount } from './listCap';
import { closedPrimaryFilter, isCaseScreen, offeredPrimaryFiltersOf, type ListScreen, type PrimaryFilter } from './primaryFilters';
import type { TextKey } from './translation';
import { language, texts } from './wording';

const props = defineProps<{ screen: ListScreen; chosen: PrimaryFilter }>();
defineEmits<{ choose: [filter: PrimaryFilter]; acknowledge: [] }>();

// Shown while the mouse is over the button, and forgotten when it leaves.
const countOfClosed = ref<number>();
const showTheCountOfClosed = async () => {
  if (isCaseScreen(props.screen)) return;
  countOfClosed.value = await askForTheCountOfClosedTasks(props.screen as 'all-tasks' | 'my-tasks').catch(() => undefined);
};
const forgetTheCountOfClosed = () => {
  countOfClosed.value = undefined;
};

const countOf = (mode: PrimaryFilter): number | undefined =>
  mode === closedPrimaryFilter ? countOfClosed.value : countsOfPrimaryFilters[props.screen][mode];

const labelOf = (mode: PrimaryFilter, label: TextKey): string => {
  const count = countOf(mode);
  return count === undefined ? texts()[label] : `${texts()[label]} (${numberFormatterOf(language.value).format(count)})`;
};

const legendEntries: { look: string; label: TextKey }[] = [
  { look: 'new', label: 'legendNew' },
  { look: 'changed', label: 'legendChanged' },
  { look: 'removed', label: 'legendRemoved' },
  { look: 'completed', label: 'legendCompleted' },
  { look: 'cancelled', label: 'legendCancelled' },
  { look: 'suspended', label: 'legendSuspended' },
];
</script>

<template>
  <div class="status-line" data-testid="status-line">
    <div class="primary-filters" role="group" :aria-label="texts().primaryFilters">
      <v-btn
        v-for="filter in offeredPrimaryFiltersOf(screen)"
        :key="filter.mode"
        size="small"
        :variant="filter.mode === chosen ? 'flat' : 'text'"
        :color="filter.mode === chosen ? 'primary' : undefined"
        :aria-pressed="filter.mode === chosen"
        :title="noticeOfCount(countOf(filter.mode))"
        @click="$emit('choose', filter.mode)"
        @mouseenter="filter.mode === closedPrimaryFilter && showTheCountOfClosed()"
        @mouseleave="filter.mode === closedPrimaryFilter && forgetTheCountOfClosed()"
      >{{ labelOf(filter.mode, filter.label) }}</v-btn>
    </div>
    <v-btn size="small" variant="text" data-testid="acknowledge" @click="$emit('acknowledge')">{{ texts().acknowledge }}</v-btn>
    <ul class="legend" data-testid="legend" :aria-label="texts().legend">
      <li v-for="entry in legendEntries" :key="entry.look" data-testid="legend-entry" :class="`look-${entry.look}`">
        <span class="swatch" aria-hidden="true" />{{ texts()[entry.label] }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.status-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 24px;
  padding: 4px 16px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  background: rgb(var(--v-theme-surface));
}
.primary-filters { display: inline-flex; gap: 4px; }
.legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0; list-style: none; font-size: 0.8rem; }
.legend li { display: inline-flex; align-items: center; gap: 6px; }
.swatch { display: inline-block; width: 14px; height: 14px; border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); border-radius: 2px; }
.look-new .swatch { background: rgb(var(--v-theme-success)); }
.look-changed .swatch { background: rgb(var(--v-theme-warning)); }
.look-removed .swatch { background: rgb(var(--v-theme-error)); }
.look-completed .swatch { background: rgba(var(--v-theme-on-surface), 0.12); }
.look-cancelled { text-decoration: line-through; }
.look-cancelled .swatch { background: rgba(var(--v-theme-on-surface), 0.12); }
.look-suspended { opacity: 0.6; }
</style>
