import { computed, watch } from 'vue';
import { openTask } from './openTask';
import { openWorkflow } from './openWorkflow';
import { router } from './router';
import type { ScreenName } from './screens';
import { textOf } from './taskColumns';
import { language, texts } from './wording';

type Titled = { id: string; title?: Parameters<typeof textOf>[0] };

// A task or a case shows its word until its data is there. The one opened before does not count.
const titleOrWord = (record: Titled | undefined, id: unknown, word: string): string =>
  (record?.id === id && textOf(record?.title, language.value)) || word;

const nameOfTheScreen = computed((): string | undefined => {
  const { meta, params } = router.currentRoute.value;
  const names: { [screen in ScreenName]: () => string } = {
    'all-tasks': () => texts().allTasks,
    'my-tasks': () => texts().myTasks,
    cases: () => texts().cases,
    notifications: () => texts().notifications,
    task: () => titleOrWord(openTask.value, params.id, texts().task),
    workflow: () => titleOrWord(openWorkflow.value, params.id, texts().case),
  };
  // The start page shows the frame only, so it has no name.
  return names[meta.screen as ScreenName]?.();
});

/**
 * Keeps the title of the browser tab: the screen first, then the application. It is written again on every change of the
 * address, because a part of a workflow module may have set a title of its own.
 */
export const keepTheTitleOfTheTab = (titleOfTheApplication: string): void => {
  watch([nameOfTheScreen, router.currentRoute], ([name]) => {
    document.title = name ? `${name} - ${titleOfTheApplication}` : titleOfTheApplication;
  }, { immediate: true });
};
