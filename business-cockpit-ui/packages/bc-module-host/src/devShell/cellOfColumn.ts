import type { Column } from '@acme/bc-module-kit';

export type CellOfColumn = { text: string; empty: boolean };

const valueAtPath = (row: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((value, key) => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined), row);

const textOfMap = (value: Record<string, string>, language: string): string => value[language] ?? Object.values(value)[0] ?? '';

/** A title per language in the language chosen, else English, else any. */
export const textInLanguage = (map: Record<string, string>, language: string): string => map[language] ?? map.en ?? Object.values(map)[0] ?? '';

/** A cell as the cockpit draws the `type` of the column: the value at `path`, marked empty when there is none. */
export function cellOfColumn(row: unknown, column: Pick<Column, 'path' | 'type'>, language: string): CellOfColumn {
  const value = valueAtPath(row, column.path);
  if (value === undefined || value === null) return { text: '', empty: true };
  const dateOptions: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' };
  if (column.type === 'i18n' && typeof value === 'object') return { text: textOfMap(value as Record<string, string>, language), empty: false };
  if (column.type === 'person' && typeof value === 'object') {
    const person = value as { displayShort?: string; email?: string; id?: string };
    return { text: person.displayShort ?? person.email ?? person.id ?? '', empty: false };
  }
  if (column.type === 'date' && typeof value === 'string') return { text: new Intl.DateTimeFormat(language, dateOptions).format(new Date(value)), empty: false };
  if (column.type === 'date-time' && typeof value === 'string') {
    const moment = new Date(value);
    return { text: `${new Intl.DateTimeFormat(language, dateOptions).format(moment)} ${new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(moment)}`, empty: false };
  }
  if (column.type === 'time' && typeof value === 'string') return { text: new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(`1970-01-01T${value}Z`)), empty: false };
  if (typeof value === 'number') return { text: new Intl.NumberFormat(language).format(value), empty: false };
  if (typeof value === 'boolean') return { text: value ? 'Yes' : 'No', empty: false };
  if (typeof value === 'string') return { text: value, empty: false };
  return { text: 'This column needs a type', empty: false };
}
