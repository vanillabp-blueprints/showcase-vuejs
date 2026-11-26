import { reactive } from 'vue';
import { OfficialTasklistApi, OfficialWorkflowlistApi } from './generated/official-gui-api';
import { clientOfMyTasks } from './guiApiClients';
import { closedPrimaryFilter, defaultCasePrimaryFilter, defaultPrimaryFilter, type PrimaryFilter, type TaskPrimaryFilter } from './primaryFilters';

export const counts = reactive<{ myTasks?: number; allTasks?: number; cases?: number }>({});

export type CountsOfPrimaryFilters = Partial<Record<PrimaryFilter, number>>;

// The primary filters of each task list show their counts in the status line.
export const countsOfPrimaryFilters = reactive<{ 'all-tasks': CountsOfPrimaryFilters; 'my-tasks': CountsOfPrimaryFilters; cases: CountsOfPrimaryFilters }>({
  'all-tasks': {},
  'my-tasks': {},
  cases: {},
});

const myTasks = new OfficialTasklistApi({ client: clientOfMyTasks });
const allTasks = new OfficialTasklistApi();
const cases = new OfficialWorkflowlistApi();

const countOf = (answer: { counts: { count: number }[] }): number => answer.counts[0].count;

// One request counts for the toggle of the header and for the status line of the list. The toggle
// always counts the default primary filter of the interview, so its numbers mean the same for every
// user, whichever primary filter a list was left on. That count is also the one of the default
// primary filter in the status line.
const allOpenFilter: TaskPrimaryFilter = 'OpenTasksWithFollowUp';

const countRequestOf = (filters: { key: string; mode: TaskPrimaryFilter }[]) => ({ userTaskCountsRequest: { filters } });

const countsOfPrimaryFiltersIn = (answer: { counts: { key: string; count: number }[] }): CountsOfPrimaryFilters => {
  const countOfKey = (key: string) => answer.counts.find((entry) => entry.key === key)?.count;
  return { [defaultPrimaryFilter]: countOfKey('toggle'), [allOpenFilter]: countOfKey(allOpenFilter) };
};

const askForTheCountsOfTasks = async (): Promise<void> => {
  const request = countRequestOf([
    { key: 'toggle', mode: defaultPrimaryFilter },
    { key: allOpenFilter, mode: allOpenFilter },
  ]);
  const [mine, all] = await Promise.all([myTasks.countUserTasks(request), allTasks.countUserTasks(request)]);
  counts.myTasks = countOf(mine);
  counts.allTasks = countOf(all);
  countsOfPrimaryFilters['my-tasks'] = countsOfPrimaryFiltersIn(mine);
  countsOfPrimaryFilters['all-tasks'] = countsOfPrimaryFiltersIn(all);
};

// Not kept: every mouse-over asks again.
export const askForTheCountOfClosedTasks = async (screen: 'all-tasks' | 'my-tasks'): Promise<number> => {
  const api = screen === 'my-tasks' ? myTasks : allTasks;
  return countOf(await api.countUserTasks(countRequestOf([{ key: closedPrimaryFilter, mode: closedPrimaryFilter }])));
};

// Both primary filters of the case list show their count, so one request counts them.
const askForTheCountOfCases = async (): Promise<void> => {
  const answer = await cases.countWorkflows({
    workflowCountsRequest: { filters: [{ key: 'toggle', mode: defaultCasePrimaryFilter }, { key: 'Done', mode: 'Done' }] },
  });
  const countOfKey = (key: string) => answer.counts.find((entry) => entry.key === key)?.count;
  counts.cases = countOfKey('toggle');
  countsOfPrimaryFilters.cases = { [defaultCasePrimaryFilter]: countOfKey('toggle'), Done: countOfKey('Done') };
};

export const askForAllCounts = async (): Promise<void> => {
  await Promise.all([askForTheCountsOfTasks(), askForTheCountOfCases()]);
};

export const askForTheCountsOfKind = (kind: string): Promise<void> | undefined => {
  if (kind === 'UserTask') return askForTheCountsOfTasks();
  if (kind === 'Workflow') return askForTheCountOfCases();
  return undefined;
};
