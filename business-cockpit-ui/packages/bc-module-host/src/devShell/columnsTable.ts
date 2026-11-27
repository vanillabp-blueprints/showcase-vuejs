import type { Column, GuiApiData } from '@acme/bc-module-kit';
import { cellOfColumn, textInLanguage, type CellOfColumn } from './cellOfColumn.ts';

export type EntryOfColumns = GuiApiData & { id: string; title: { [language: string]: string } };

export interface ColumnsTable {
  /** The heading of each column, with its `path` below it. */
  heads: { title: string; path: string }[];
  rows: {
    title: string;
    /** `undefined`: the module returns no columns for this entry. */
    cells: CellOfColumn[] | undefined;
    /** The `path` of each cell, for the note of an empty one. */
    paths: string[];
  }[];
}

/**
 * The table the columns page shows for one block of entries: the columns of the first entry which
 * has some form the heads, each entry is a row of cells drawn as the cockpit draws them.
 */
export function tableOfColumns(entries: EntryOfColumns[], columnsOf: ((entry: GuiApiData) => Column[] | undefined) | undefined, language: string): ColumnsTable {
  const rows = entries.map((entry) => ({ entry, columns: columnsOf?.(entry) }));
  const shown = rows.find((row) => row.columns !== undefined)?.columns ?? [];
  return {
    heads: shown.map((column) => ({ title: textInLanguage(column.title, language), path: column.path })),
    rows: rows.map(({ entry, columns }) => ({
      title: textInLanguage(entry.title, language),
      cells: columns?.map((column) => cellOfColumn(entry, column, language)),
      paths: columns?.map((column) => column.path) ?? [],
    })),
  };
}
