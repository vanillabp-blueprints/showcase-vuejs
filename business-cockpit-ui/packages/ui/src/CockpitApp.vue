<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AppHeader from './AppHeader.vue';
import AppMenu from './AppMenu.vue';
import CockpitOverlays from './CockpitOverlays.vue';
import { askForAllCounts, askForTheCountsOfKind } from './counts';
import { loadCurrentUser } from './currentUser';
import type { User } from './generated/official-gui-api';
import { listenToOtherTabs } from './openTask';
import { LoginApi } from './generated/cockpit-gui-api';
import { router } from './router';
import { screens } from './screens';
import { keepTheTitleOfTheTab } from './tabTitle';
import { useTheThemeOfTheUser } from './theme';
import { keepThePathOfTheLanguage } from './translatedPaths';
import { listenToUpdates } from './updates';
import { offerLanguages, useTheLanguageOfTheUser } from './wording';

const currentUser = ref<User>();
const title = ref('');
const menuIsOpen = ref(false);
let stopListeningToTabs = () => {};

const askAgainWhenTheTabIsVisible = () => {
  if (document.visibilityState === 'visible') askForAllCounts();
};

const isListScreen = (name: unknown): boolean => screens.some((screen) => screen.isList && screen.name === name);

onMounted(async () => {
  const user = await loadCurrentUser();
  if (!user) return;
  const information = await new LoginApi().appInformation();
  title.value = information.titleLong;
  offerLanguages(information.additionalProperties?.languages);
  await useTheLanguageOfTheUser();
  await useTheThemeOfTheUser();
  void keepThePathOfTheLanguage();
  keepTheTitleOfTheTab(information.titleShort);
  // The requests go out before the header shows the user, so a page which is quiet after it
  // has nothing more to ask.
  askForAllCounts();
  listenToUpdates(askForTheCountsOfKind);
  stopListeningToTabs = listenToOtherTabs();
  currentUser.value = user;
});

document.addEventListener('visibilitychange', askAgainWhenTheTabIsVisible);
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', askAgainWhenTheTabIsVisible);
  stopListeningToTabs();
});
router.afterEach((to, from) => {
  if (from.matched.length > 0 && to.fullPath !== from.fullPath && isListScreen(to.meta.screen)) askForAllCounts();
});
</script>

<template>
  <v-app>
    <template v-if="currentUser">
      <AppHeader :title="title" :user="currentUser" :user-name="currentUser.display ?? currentUser.id" @open-menu="menuIsOpen = true" />
      <AppMenu v-model="menuIsOpen" :user="currentUser" />
      <v-main><router-view /></v-main>
      <CockpitOverlays />
    </template>
  </v-app>
</template>
