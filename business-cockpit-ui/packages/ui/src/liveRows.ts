import type { UserTaskEvent } from './generated/cockpit-gui-api';

// What a list needs of an event of a task or of a case.
export type ReportedChange = Pick<UserTaskEvent, 'id' | 'initiator' | 'initiatorKind'>;
import type { UserTask } from './generated/official-gui-api';

export type RowMark = 'new' | 'updated' | 'removed';

type WhoChanged = Pick<UserTaskEvent, 'initiator' | 'initiatorKind'>;

export const isChangeOfUser = (event: WhoChanged, userId: string | undefined): boolean =>
  event.initiatorKind === 'USER' && event.initiator === userId;

// Another person made the change; the system and the cockpit are nobody who works on the task.
export const isChangeOfOther = (event: WhoChanged, userId: string | undefined): boolean =>
  event.initiatorKind === 'USER' && event.initiator !== userId;

// A row is marked unless every change reported for it was the user's own, which the user expects.
const isChangedByOthers = (id: string, events: ReportedChange[], userId: string | undefined): boolean =>
  events.some((event) => event.id === id && !isChangeOfUser(event, userId));

export type LiveWindow = {
  held: UserTask[];
  answered: UserTask[];
  events: ReportedChange[];
  marks: Record<string, RowMark>;
  userId: string | undefined;
};

// The rows of the window after a new answer of the server, in the order of the answer.
// A row the server no longer returns stays at the place it had and is marked as removed.
export const mergeLiveWindow = ({ held, answered, events, marks, userId }: LiveWindow): { rows: UserTask[]; marks: Record<string, RowMark> } => {
  const known = new Set(held.map(({ id }) => id));
  const returned = new Set(answered.map(({ id }) => id));
  const rows = [...answered];
  held.forEach((task, place) => { if (!returned.has(task.id)) rows.splice(Math.min(place, rows.length), 0, task); });

  // A row only moved into the window from beyond it has no event and is not new.
  const isNew = (id: string): boolean => marks[id] === 'new' || (!known.has(id) && isChangedByOthers(id, events, userId));
  const isUpdated = (id: string): boolean => marks[id] === 'updated' || isChangedByOthers(id, events, userId);

  const next: Record<string, RowMark> = {};
  for (const { id } of rows) {
    if (!returned.has(id)) next[id] = 'removed';
    else if (isNew(id)) next[id] = 'new';
    else if (known.has(id) && isUpdated(id)) next[id] = 'updated';
  }
  return { rows, marks: next };
};

// Rows the server no longer returns push the rows below them down. The window never holds more rows than its pages,
// so the rows pushed out of its end are read again like every page the user scrolls to.
export const fitToPages = (merged: { rows: UserTask[]; marks: Record<string, RowMark> }, pages: number, size: number) => {
  const rows = merged.rows.slice(0, pages * size);
  const marks = Object.fromEntries(rows.flatMap(({ id }) => (merged.marks[id] ? [[id, merged.marks[id]]] : [])));
  return { rows, marks };
};

export const countOfMarked = (marks: Record<string, RowMark>, mark: RowMark): number =>
  Object.values(marks).filter((one) => one === mark).length;

export const chunksOf = <Row>(rows: Row[], size: number, firstPage: number): Record<number, Row[]> => {
  const pages: Record<number, Row[]> = {};
  for (let start = 0; start < rows.length; start += size) pages[firstPage + start / size] = rows.slice(start, start + size);
  return pages;
};
