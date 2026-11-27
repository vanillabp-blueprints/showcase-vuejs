import type { UserTaskRetrieveMode, WorkflowRetrieveMode } from './generated/official-gui-api';
import { settingKeyOf } from './settingsService';
import type { TextKey } from './translation';

export type TaskPrimaryFilter = Extract<UserTaskRetrieveMode, 'OpenTasksWithoutFollowUp' | 'OpenTasksWithFollowUp' | 'ClosedTasksOnly'>;
export type CasePrimaryFilter = Extract<WorkflowRetrieveMode, 'InProgress' | 'Done'>;
export type PrimaryFilter = TaskPrimaryFilter | CasePrimaryFilter;

// A list shows the user tasks or the cases; the primary filters of the two kinds differ.
export type ListScreen = 'all-tasks' | 'my-tasks' | 'cases';

export const isCaseScreen = (screen: ListScreen): boolean => screen === 'cases';

// The interview decides which primary filters are offered, and their order.
const offeredForTasks: { mode: PrimaryFilter; label: TextKey }[] = [
  { mode: 'OpenTasksWithoutFollowUp', label: 'filterOpen' },
  { mode: 'OpenTasksWithFollowUp', label: 'filterAllOpen' },
  { mode: 'ClosedTasksOnly', label: 'filterClosed' },
];

const offeredForCases: { mode: PrimaryFilter; label: TextKey }[] = [
  { mode: 'InProgress', label: 'filterInProgress' },
  { mode: 'Done', label: 'filterDone' },
];

export const offeredPrimaryFiltersOf = (screen: ListScreen): { mode: PrimaryFilter; label: TextKey }[] =>
  isCaseScreen(screen) ? offeredForCases : offeredForTasks;

export const defaultPrimaryFilter: TaskPrimaryFilter = 'OpenTasksWithoutFollowUp';
export const defaultCasePrimaryFilter: CasePrimaryFilter = 'InProgress';

export const defaultPrimaryFilterOf = (screen: ListScreen): PrimaryFilter =>
  isCaseScreen(screen) ? defaultCasePrimaryFilter : defaultPrimaryFilter;

// The count of this one grows without end, so it is asked only when somebody wants to see it.
export const closedPrimaryFilter: TaskPrimaryFilter = 'ClosedTasksOnly';

export const isPrimaryFilterOf = (screen: ListScreen, value: unknown): value is PrimaryFilter =>
  offeredPrimaryFiltersOf(screen).some(({ mode }) => mode === value);

// Each list keeps the primary filter chosen last on its own, as bc:<list>:primaryFilter.
export const primaryFilterSettingKeyOf = (screen: string): string => settingKeyOf(screen, 'primaryFilter');
