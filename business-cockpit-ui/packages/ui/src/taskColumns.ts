import type { UserTask, UserTaskRetrieveMode } from './generated/official-gui-api';
import { defaultLanguage, type Language, type TextKey } from './translation';

export type TaskColumn = {
  // the field of the GUI API, which is also what the list sorts and filters by
  path: string;
  heading?: TextKey;
};

// The order of the interview. The id column is the checkbox of the row and shows no id.
const fixedColumns: TaskColumn[] = [
  { path: 'id' },
  { path: 'businessId', heading: 'columnBusinessId' },
  { path: 'workflowTitle', heading: 'columnCaseKind' },
  { path: 'title', heading: 'columnTitle' },
  { path: 'dueDate', heading: 'columnDue' },
  { path: 'assignee', heading: 'columnAssignee' },
  { path: 'candidateUsers', heading: 'columnCandidateUsers' },
  { path: 'note', heading: 'columnNotes' },
  { path: 'followUpDate', heading: 'columnFollowUp' },
  { path: 'endedAt', heading: 'columnEnded' },
];

const modesWithFollowUp: UserTaskRetrieveMode[] = ['OpenTasksWithFollowUp', 'OpenTaskOnlyFollowUp'];

const isShownIn = (column: TaskColumn, mode: UserTaskRetrieveMode): boolean => {
  if (column.path === 'followUpDate') return modesWithFollowUp.includes(mode);
  if (column.path === 'endedAt') return mode === 'ClosedTasksOnly';
  return true;
};

export const fixedColumnsOf = (mode: UserTaskRetrieveMode): TaskColumn[] =>
  fixedColumns.filter((column) => isShownIn(column, mode));

// A text per language: the language of the user, then the default language, then any.
export const textOf = (translatable: UserTask['title'] | undefined, language: Language): string =>
  translatable?.[language] ?? translatable?.[defaultLanguage] ?? Object.values(translatable ?? {})[0] ?? '';

// Fixed columns come first and stay as they are; a module column adds only a path not yet shown.
export const withModuleColumns = (fixed: TaskColumn[], fromModules: TaskColumn[]): TaskColumn[] => {
  const shown = new Set(fixed.map((column) => column.path));
  return [...fixed, ...fromModules.filter((column) => !shown.has(column.path))];
};
