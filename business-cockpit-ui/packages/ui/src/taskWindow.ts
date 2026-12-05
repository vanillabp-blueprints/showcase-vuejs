import { pageSize } from './taskListFetch';

// A row is this high, so the scroll bar can be sized without drawing the rows.
export const rowHeight = 48;

// Rows drawn above and below the visible ones, so a small scroll shows no gap.
const rowsDrawnBeyond = 5;

export type RowRange = { first: number; last: number };

export const pageOfRow = (row: number): number => Math.floor(row / pageSize);

export const visibleRowsOf = (scrollTop: number, areaHeight: number, total: number): RowRange => ({
  first: Math.min(Math.floor(scrollTop / rowHeight), Math.max(total - 1, 0)),
  last: Math.min(Math.ceil((scrollTop + areaHeight) / rowHeight) - 1, total - 1),
});

export const drawnRowsOf = (visible: RowRange, total: number): RowRange => ({
  first: Math.max(visible.first - rowsDrawnBeyond, 0),
  last: Math.min(visible.last + rowsDrawnBeyond, total - 1),
});

// The pages of the visible rows plus one page ahead in both directions.
export const windowOf = (visible: RowRange, total: number): number[] => {
  if (total === 0) return [0];
  const lastPage = pageOfRow(total - 1);
  const first = Math.max(pageOfRow(visible.first) - 1, 0);
  const last = Math.min(pageOfRow(Math.max(visible.last, visible.first)) + 1, lastPage);
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
};
