<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import type { NotificationConfiguration, NotificationMedium, NotificationWorkflow, RecipientMediumConfiguration } from './generated/official-gui-api';
import { kindKeyOf, readNotificationSettings, storeConfiguration, storeRecipient } from './notificationSettings';
import { textOf } from './taskColumns';
import { language, texts } from './wording';

type KindChoice = { none?: boolean; allViaMedium?: Record<string, boolean> };

const failed = ref(false);
const media = ref<NotificationMedium[]>([]);
const kinds = ref<NotificationWorkflow[]>([]);
const recipients = ref<RecipientMediumConfiguration[]>([]);
const all = reactive<Record<string, boolean>>({});
const choices = reactive<Record<string, KindChoice>>({});
// What the user typed per channel and field, and what the server refused.
const typed = reactive<Record<string, string>>({});
const refused = reactive<Record<string, string>>({});

const fieldKeyOf = (medium: string, type: string) => `${medium}-${type}`;

onMounted(async () => {
  try {
    const settings = await readNotificationSettings();
    media.value = settings.media;
    kinds.value = settings.workflows;
    recipients.value = settings.recipients;
    for (const { type } of settings.media) all[type] = settings.configuration.globalAllViaMedium?.[type] ?? false;
    Object.assign(choices, settings.configuration.perWorkflow);
    for (const { medium, values } of settings.recipients) {
      for (const { type, value } of values ?? []) typed[fieldKeyOf(medium, type)] = value ?? '';
    }
  } catch {
    failed.value = true;
  }
});

const store = () => {
  const perWorkflow: NotificationConfiguration['perWorkflow'] = {};
  for (const [key, choice] of Object.entries(choices)) perWorkflow[key] = { ...choice, allViaMedium: choice.allViaMedium && { ...choice.allViaMedium } };
  void storeConfiguration({ globalAllViaMedium: { ...all }, perWorkflow });
};

const followsAll = (kind: NotificationWorkflow) => !(kindKeyOf(kind) in choices);
const isChosen = (kind: NotificationWorkflow, medium: string) =>
  followsAll(kind) ? all[medium] : !!choices[kindKeyOf(kind)].allViaMedium?.[medium];

const chooseAll = (medium: string, wanted: boolean) => {
  all[medium] = wanted;
  store();
};

// A kind of case which has a choice of its own overrides the first row; without one it follows it.
const followOrChoose = (kind: NotificationWorkflow, follows: boolean) => {
  const key = kindKeyOf(kind);
  if (follows) delete choices[key];
  else choices[key] = { allViaMedium: { ...all } };
  store();
};

const choose = (kind: NotificationWorkflow, medium: string, wanted: boolean) => {
  const key = kindKeyOf(kind);
  const flags = Object.fromEntries(media.value.map(({ type }) => [type, isChosen(kind, type)]));
  flags[medium] = wanted;
  choices[key] = Object.values(flags).some(Boolean) ? { allViaMedium: flags } : { none: true };
  store();
};

const storeRecipientOf = async ({ medium, values }: RecipientMediumConfiguration) => {
  const fields = Object.fromEntries((values ?? []).map(({ type }) => [type, typed[fieldKeyOf(medium, type)] ?? '']));
  const keys = Object.keys(fields).map((type) => fieldKeyOf(medium, type));
  keys.forEach((key) => delete refused[key]);
  try {
    await storeRecipient(medium, fields);
  } catch (error) {
    const reason = (error as { message?: string }).message || texts().notificationsNotStored;
    keys.forEach((key) => (refused[key] = reason));
  }
};
</script>

<template>
  <main class="settings" data-testid="notification-settings">
    <h1>{{ texts().notifications }}</h1>
    <p v-if="failed">{{ texts().notificationsNotLoaded }}</p>
    <template v-else>
      <p>{{ texts().notificationsIntro }}</p>
      <v-table class="choices">
        <thead>
          <tr>
            <th>{{ texts().notificationsKind }}</th>
            <th v-for="medium in media" :key="medium.type" :data-testid="`channel-${medium.type}`">{{ textOf(medium.name, language) || medium.type }}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{{ texts().notificationsAllCases }}</th>
            <td v-for="medium in media" :key="medium.type">
              <v-checkbox-btn :model-value="all[medium.type]" :data-testid="`notify-all-${medium.type}`" :aria-label="textOf(medium.name, language)" @update:model-value="chooseAll(medium.type, !!$event)" />
            </td>
            <td />
          </tr>
          <tr v-for="kind in kinds" :key="kindKeyOf(kind)">
            <th scope="row" :data-testid="`kind-${kindKeyOf(kind)}`">{{ textOf(kind.workflowTitle, language) || kind.bpmnProcessId }}</th>
            <td v-for="medium in media" :key="medium.type">
              <v-checkbox-btn
                :model-value="isChosen(kind, medium.type)"
                :disabled="followsAll(kind)"
                :data-testid="`notify-${kindKeyOf(kind)}-${medium.type}`"
                :aria-label="textOf(medium.name, language)"
                @update:model-value="choose(kind, medium.type, !!$event)"
              />
            </td>
            <td>
              <v-checkbox :model-value="followsAll(kind)" :label="texts().notificationsFollowAll" hide-details density="compact" :data-testid="`follow-${kindKeyOf(kind)}`" @update:model-value="followOrChoose(kind, !!$event)" />
            </td>
          </tr>
        </tbody>
      </v-table>

      <h2 v-if="recipients.length">{{ texts().notificationsWhere }}</h2>
      <form v-for="recipient in recipients" :key="recipient.medium" class="recipient" @submit.prevent="storeRecipientOf(recipient)">
        <h3>{{ textOf(recipient.name, language) || recipient.medium }}</h3>
        <v-text-field
          v-for="field in recipient.values"
          :key="field.type"
          v-model="typed[fieldKeyOf(recipient.medium, field.type)]"
          :label="textOf(field.title, language) || field.type"
          :hint="textOf(field.description, language)"
          persistent-hint
          :error-messages="refused[fieldKeyOf(recipient.medium, field.type)]"
          :data-testid="`recipient-${recipient.medium}-${field.type}`"
        />
        <v-btn type="submit" color="primary" :data-testid="`save-recipient-${recipient.medium}`">{{ texts().save }}</v-btn>
      </form>
    </template>
  </main>
</template>

<style scoped>
.settings {
  max-width: 60rem;
  margin: 0 auto;
  padding: var(--space-5);
  display: grid;
  gap: var(--space-4);
}
.recipient {
  display: grid;
  gap: var(--space-3);
  max-width: 28rem;
}
</style>
