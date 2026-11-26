import { textOf } from './taskColumns';
import type { Language } from './translation';

// A column a module brings for a row, as its data entry answers.
export type ModuleColumn = {
  title: Record<string, string>;
  path: string;
  type?: string;
  priority?: number;
  width?: string;
  show?: boolean;
  sortable?: boolean;
  filterable?: boolean;
  resizeable?: boolean;
};

const lastPriority = Number.POSITIVE_INFINITY;

// The columns of the rows of the window, in the order of the rows: a path counts once, as the first row that has it says,
// and a column with show: false is not drawn. The smallest priority comes first, equal ones as they appeared.
export const columnsOfWindow = (answers: (ModuleColumn[] | undefined)[]): ModuleColumn[] => {
  const first = new Map<string, ModuleColumn>();
  answers.flat().forEach((column) => column && !first.has(column.path) && first.set(column.path, column));
  return [...first.values()]
    .filter((column) => column.show !== false)
    .sort((one, other) => (one.priority ?? lastPriority) - (other.priority ?? lastPriority));
};

export const headingOf = (column: ModuleColumn, language: Language): string => textOf(column.title, language);

// The value of a cell is the path resolved against the row, with dots as separators.
export const valueAt = (row: object, path: string): unknown =>
  path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], row);
