import type { UserTaskRetrieveMode } from './generated/official-gui-api';
import { settingKeyOf } from './settingsService';
import type { TextKey } from './translation';

export type PrimaryFilter = Extract<UserTaskRetrieveMode, 'OpenTasksWithoutFollowUp' | 'OpenTasksWithFollowUp' | 'ClosedTasksOnly'>;

// The interview decides which primary filters are offered, and their order.
export const offeredPrimaryFilters: { mode: PrimaryFilter; label: TextKey }[] = [
  { mode: 'OpenTasksWithoutFollowUp', label: 'filterOpen' },
  { mode: 'OpenTasksWithFollowUp', label: 'filterAllOpen' },
  { mode: 'ClosedTasksOnly', label: 'filterClosed' },
];

export const defaultPrimaryFilter: PrimaryFilter = 'OpenTasksWithoutFollowUp';

// The count of this one grows without end, so it is asked only when somebody wants to see it.
export const closedPrimaryFilter: PrimaryFilter = 'ClosedTasksOnly';

export const isPrimaryFilter = (value: unknown): value is PrimaryFilter =>
  offeredPrimaryFilters.some(({ mode }) => mode === value);

// Each list keeps the primary filter chosen last on its own.
export const primaryFilterSettingKeyOf = (screen: string): string => settingKeyOf('primaryFilter', screen);
