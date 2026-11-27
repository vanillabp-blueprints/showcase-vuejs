<script setup lang="ts">
import { ref, watch } from 'vue';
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

const kindOf = (row: RightRow): string => (row.kind === 'role' ? texts().kindRole : texts().kindRight);
const givenByOf = (row: RightRow): string => (row.givenBy === givenByTheOrganisation ? texts().givenByOrganisation : row.givenBy);
</script>

<template>
  <span class="name" data-testid="user-short-name">
    {{ shortFormOf(props.user) }}
    <v-menu v-model="isOpen" activator="parent" open-on-hover :open-on-click="false" location="bottom end" :close-delay="150">
      <v-card class="overview" data-testid="rights-overview">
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
