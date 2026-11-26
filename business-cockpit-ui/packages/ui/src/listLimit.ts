// The rules of a capped list, with the limit as a parameter so they can be tried with any limit.

// Rows a list holds for a real total: never more than the limit.
export const listedRowsOf = (total: number, limit: number): number => Math.min(total, limit);

export const isCapped = (total: number, limit: number): boolean => total > limit;

// The page which crosses the limit keeps only the rows up to the limit.
export const cutPageAtLimit = <Row>(rows: Row[], pageNumber: number, pageSize: number, limit: number): Row[] =>
  rows.slice(0, Math.max(limit - pageNumber * pageSize, 0));

// Rows a live update added are not counted by the server yet, so they stay on top of the limit.
export const rowsAllowedOf = (limit: number, rowsAddedLive: number): number => limit + rowsAddedLive;

// The notice row stands after the last row of a capped list and nowhere else.
export const showsNoticeAfterRow = (limit: number, row: number, total: number): boolean =>
  isCapped(total, limit) && row === listedRowsOf(total, limit) - 1;
