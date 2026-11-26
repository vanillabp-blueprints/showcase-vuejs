import { numberFormatterOf } from './formatting';
import { isCapped as isCappedAt, listedRowsOf as listedRowsAt } from './listLimit';
import { maxListEntries } from './maxListEntries';
import { language, texts } from './wording';

// Rows a list holds for a real total: never more than the limit.
export const listedRowsOf = (total: number): number => listedRowsAt(total, maxListEntries);

export const isCapped = (total: number): boolean => isCappedAt(total, maxListEntries);

export const noticeOfCappedList = (): string =>
  texts().listIsCapped.replace('{limit}', numberFormatterOf(language.value).format(maxListEntries));

// The text a count above the limit shows on mouse-over; a count below it shows none.
export const noticeOfCount = (count: number | undefined): string | undefined =>
  count !== undefined && isCapped(count) ? noticeOfCappedList() : undefined;
