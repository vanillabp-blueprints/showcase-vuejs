import { reactive } from 'vue';
import { OfficialTasklistApi, OfficialWorkflowlistApi } from './generated/official-gui-api';
import { clientOfMyTasks } from './guiApiClients';

export const counts = reactive<{ myTasks?: number; allTasks?: number; cases?: number }>({});

// The toggle always counts the default primary filter of the interview, so its numbers mean the
// same for every user, whichever primary filter a list was left on.
export const defaultPrimaryFilter = 'OpenTasksWithoutFollowUp';
const defaultCaseFilter = 'InProgress';

const myTasks = new OfficialTasklistApi({ client: clientOfMyTasks });
const allTasks = new OfficialTasklistApi();
const cases = new OfficialWorkflowlistApi();

const countOf = (answer: { counts: { count: number }[] }): number => answer.counts[0].count;

const askForTheCountOfTasks = async (): Promise<void> => {
  const request = { userTaskCountsRequest: { filters: [{ key: 'toggle', mode: defaultPrimaryFilter as 'OpenTasksWithoutFollowUp' }] } };
  const [mine, all] = await Promise.all([myTasks.countUserTasks(request), allTasks.countUserTasks(request)]);
  counts.myTasks = countOf(mine);
  counts.allTasks = countOf(all);
};

const askForTheCountOfCases = async (): Promise<void> => {
  const answer = await cases.countWorkflows({
    workflowCountsRequest: { filters: [{ key: 'toggle', mode: defaultCaseFilter as 'InProgress' }] },
  });
  counts.cases = countOf(answer);
};

export const askForAllCounts = async (): Promise<void> => {
  await Promise.all([askForTheCountOfTasks(), askForTheCountOfCases()]);
};

export const askForTheCountsOfKind = (kind: string): Promise<void> | undefined => {
  if (kind === 'UserTask') return askForTheCountOfTasks();
  if (kind === 'Workflow') return askForTheCountOfCases();
  return undefined;
};
