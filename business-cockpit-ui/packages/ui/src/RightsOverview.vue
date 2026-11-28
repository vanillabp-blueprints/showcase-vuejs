<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue';
import type { User } from './generated/official-gui-api';
import { rightsOfUser, type RightsOfUser } from './rightsOfUser';
import { givenByTheOrganisation, type RightRow } from './rightsTables';
import { shortFormOf } from './userNames';
import UserBadge from './UserBadge.vue';
import { texts } from './wording';

const props = defineProps<{ user: User }>();

const isOpen = ref(false);
const rights = ref<RightsOfUser>();

watch(isOpen, async (opened) => {
  if (opened && !rights.value) rights.value = await rightsOfUser();
});

const name = useTemplateRef<HTMLElement>('name');
const card = ref<{ $el: HTMLElement }>();

const closeDelayInMilliseconds = 150;
let closing: ReturnType<typeof setTimeout> | undefined;
const open = () => {
  clearTimeout(closing);
  isOpen.value = true;
};
const closeSoon = () => {
  clearTimeout(closing);
  closing = setTimeout(() => (isOpen.value = false), closeDelayInMilliseconds);
};

// A tap sends mouse and focus events as well; they would open what the tap toggles, so a touch decides alone.
// Returning the focus to the name after Escape must not open the overview again either.
let isTouching = false;
let isReturningFocus = false;
// Tab in the overview moves the focus on to the name; the name must not open the overview again, until the focus leaves it.
let isClosedByLeavingFocus = false;
const openUnlessDecidedElsewhere = () => {
  if (!isTouching && !isReturningFocus && !isClosedByLeavingFocus) open();
};
const closeSoonUnlessTouching = () => {
  if (!isTouching) closeSoon();
};
const toggleOnTouch = (event: PointerEvent) => {
  if (event.pointerType !== 'touch') return;
  isTouching = true;
  isOpen.value = !isOpen.value;
};
const forgetTouch = () => setTimeout(() => (isTouching = false), 500);

const isInsideOverview = (target: EventTarget | null) => target instanceof Node && !!card.value?.$el.contains(target);
const closeWhenFocusLeavesBoth = ({ relatedTarget }: FocusEvent) => {
  if (relatedTarget === name.value || isInsideOverview(relatedTarget)) return;
  isClosedByLeavingFocus = isOpen.value;
  isOpen.value = false;
};
const closeWhenFocusLeavesName = (event: FocusEvent) => {
  closeWhenFocusLeavesBoth(event);
  isClosedByLeavingFocus = false;
};
const closeWhenTabLeavesOverview = () => {
  isClosedByLeavingFocus = true;
  isOpen.value = false;
};
const moveFocusIntoOverview = async (event: KeyboardEvent) => {
  if (!isOpen.value) return;
  event.preventDefault();
  await nextTick();
  card.value?.$el.focus();
};
const closeAndFocusName = () => {
  isOpen.value = false;
  isReturningFocus = true;
  name.value?.focus({ preventScroll: true });
  isReturningFocus = false;
};

const kindOf = (row: RightRow): string => (row.kind === 'role' ? texts().kindRole : texts().kindRight);
const givenByOf = (row: RightRow): string => (row.givenBy === givenByTheOrganisation ? texts().givenByOrganisation : row.givenBy);
</script>

<template>
  <span
    ref="name"
    class="name"
    tabindex="0"
    data-testid="user-short-name"
    @mouseenter="openUnlessDecidedElsewhere"
    @mouseleave="closeSoonUnlessTouching"
    @focus="openUnlessDecidedElsewhere"
    @focusout="closeWhenFocusLeavesName"
    @pointerdown.passive="toggleOnTouch"
    @pointerup.passive="forgetTouch"
    @keydown.tab.exact="moveFocusIntoOverview"
    @keydown.esc="closeAndFocusName"
  >
    {{ shortFormOf(props.user) }}
    <v-menu v-model="isOpen" activator="parent" :open-on-click="false" location="bottom end">
      <v-card
        ref="card"
        class="overview"
        tabindex="-1"
        data-testid="rights-overview"
        @mouseenter="open"
        @mouseleave="closeSoon"
        @focusout="closeWhenFocusLeavesBoth"
        @keydown.tab="closeWhenTabLeavesOverview"
        @keydown.esc.stop="closeAndFocusName"
      >
        <div class="head">
          <UserBadge :user="props.user" test-id="rights-badge" />
          <h2>{{ texts().rightsTitle }}</h2>
        </div>
        <p>{{ texts().rightsSentence }}</p>
        <p v-if="!rights">{{ texts().loading }} …</p>
        <p v-else-if="rights.tables.length === 0">{{ texts().noRightsKnown }}</p>
        <section v-for="table in rights?.tables" :key="table.workflowModuleId ?? ''">
          <h3 v-if="table.workflowModuleId">{{ table.workflowModuleId }}</h3>
          <v-table density="compact">
            <thead>
              <tr>
                <th role="columnheader">{{ texts().rightName }}</th>
                <th role="columnheader">{{ texts().rightKind }}</th>
                <th role="columnheader">{{ texts().rightGivenBy }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in table.rows" :key="`${row.name}/${row.givenBy}`">
                <td>{{ row.name }}</td>
                <td>{{ kindOf(row) }}</td>
                <td>{{ givenByOf(row) }}</td>
              </tr>
            </tbody>
          </v-table>
        </section>
      </v-card>
    </v-menu>
  </span>
</template>

<style scoped>
.name {
  cursor: default;
}
.overview {
  /* The popover lies on the menu, so it needs its own, lighter ground, an edge and its own text colour. */
  background: color-mix(in srgb, rgb(var(--v-theme-on-surface)) 10%, rgb(var(--v-theme-surface)));
  color: rgb(var(--v-theme-on-surface));
  border: 1px solid color-mix(in srgb, rgb(var(--v-theme-on-surface)) 35%, transparent);
  max-width: min(32rem, 90vw);
  max-height: 66vh;
  overflow: auto;
  padding: var(--space-4);
  display: grid;
  gap: var(--space-3);
}
.head {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}
</style>
