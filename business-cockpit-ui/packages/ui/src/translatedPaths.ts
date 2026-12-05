import { watch } from 'vue';
import { router } from './router';
import { addressOf } from './addresses';
import type { ScreenName } from './screens';
import { language } from './wording';

// Whatever path of whatever language opened a screen, the address shows the path of the viewer's language.
// The address is replaced, so the history gets no entry, and query and hash stay.
export const keepThePathOfTheLanguage = async (): Promise<void> => {
  await router.isReady();
  watch([() => router.currentRoute.value, language], ([route]) => {
    const screen = route.meta.screen as ScreenName | undefined;
    if (!screen) return;
    const id = route.params.id as string | undefined;
    const wanted = addressOf(screen, id);
    if (route.path !== wanted) void router.replace({ path: wanted, query: route.query, hash: route.hash });
  }, { immediate: true });
};
