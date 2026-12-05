import type { UserTask, Workflow } from './generated/official-gui-api';
import { isCaseScreen, type ListScreen, type PrimaryFilter } from './primaryFilters';
import { defaultLanguage, type Language, type TextKey } from './translation';

export type TaskColumn = {
  // the field of the GUI API, which is also what the list sorts and filters by
  path: string;
  heading?: TextKey;
  // how the field is stored: a text per language is sorted by one language, a person by its sort name
  kind?: 'text-per-language' | 'person';
  // only these columns offer a filter
  filterable?: boolean;
  // only these columns offer sorting
  sortable?: boolean;
};

type FixedColumn = TaskColumn & { path: keyof UserTask };

// The order of the interview. The id column is the checkbox of the row and shows no id.
const fixedColumns: FixedColumn[] = [
  { path: 'id' },
  { path: 'businessId', heading: 'columnBusinessId', filterable: true, sortable: true },
  { path: 'workflowTitle', heading: 'columnCaseKind', kind: 'text-per-language', filterable: true, sortable: true },
  { path: 'title', heading: 'columnTitle', kind: 'text-per-language', filterable: true, sortable: true },
  { path: 'dueDate', heading: 'columnDue', sortable: true },
  { path: 'assignee', heading: 'columnAssignee', kind: 'person', sortable: true },
  { path: 'candidateUsers', heading: 'columnCandidateUsers' },
  { path: 'note', heading: 'columnNotes', filterable: true, sortable: true },
  { path: 'followUpDate', heading: 'columnFollowUp', sortable: true },
  { path: 'endedAt', heading: 'columnEnded', sortable: true },
];

// The case list has its own columns; it has no read marker and shows neither who may see a case nor any task field.
const fixedCaseColumns: (TaskColumn & { path: keyof Workflow })[] = [
  { path: 'id' },
  { path: 'businessId', heading: 'columnBusinessId', filterable: true, sortable: true },
  { path: 'title', heading: 'columnTitle', kind: 'text-per-language', filterable: true, sortable: true },
  { path: 'note', heading: 'columnNotes', filterable: true, sortable: true },
  { path: 'createdAt', heading: 'columnCreated', sortable: true },
  { path: 'endedAt', heading: 'columnEnded', sortable: true },
];

const modesWithFollowUp: PrimaryFilter[] = ['OpenTasksWithFollowUp'];
const modesWithEnded: PrimaryFilter[] = ['ClosedTasksOnly', 'Done'];

const isShownIn = (column: TaskColumn, mode: PrimaryFilter): boolean => {
  if (column.path === 'followUpDate') return modesWithFollowUp.includes(mode);
  if (column.path === 'endedAt') return modesWithEnded.includes(mode);
  return true;
};

export const fixedColumnsOf = (screen: ListScreen, mode: PrimaryFilter): TaskColumn[] =>
  (isCaseScreen(screen) ? fixedCaseColumns : fixedColumns).filter((column) => isShownIn(column, mode));

// The path the server sorts and filters by; it refuses a path that names no field of the list.
export const sortPathOf = (column: TaskColumn, language: Language): string => {
  if (column.kind === 'text-per-language') return `${column.path}.${language}`;
  if (column.kind === 'person') return `${column.path}.sort`;
  return column.path;
};

// A person sorts by its sort name, and by its id where two have the same name.
export const sortPathsOf = (column: TaskColumn, language: Language): string =>
  column.kind === 'person' ? `${column.path}.sort,${column.path}.id` : sortPathOf(column, language);

// A text per language: the language of the user, then the default language, then any.
export const textOf = (translatable: UserTask['title'] | undefined, language: Language): string =>
  translatable?.[language] ?? translatable?.[defaultLanguage] ?? Object.values(translatable ?? {})[0] ?? '';

// Fixed columns come first and stay as they are; a module column adds only a path not yet shown.
export const withModuleColumns = (fixed: TaskColumn[], fromModules: TaskColumn[]): TaskColumn[] => {
  const shown = new Set(fixed.map((column) => column.path));
  return [...fixed, ...fromModules.filter((column) => !shown.has(column.path))];
};
