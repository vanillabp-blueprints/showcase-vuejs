import type { Language } from './translation';

const dayFormatOf = (language: Language) =>
  new Intl.DateTimeFormat(language, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const timeFormatOf = (language: Language) =>
  new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const timeWithSecondsFormatOf = (language: Language) =>
  new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', second: '2-digit', timeZone: 'UTC' });

export type DateCell = { text: string; hover: string };

const isSameDay = (first: Date, second: Date): boolean =>
  first.toISOString().slice(0, 10) === second.toISOString().slice(0, 10);

// Today the time says more than the date, so the time shows. The mouse-over has both, with the
// seconds, as the date, a space and the time: never the T of the ISO 8601 value.
export const dateCellOf = (timestamp: string | undefined, language: Language, now: Date = new Date()): DateCell => {
  if (!timestamp) return { text: '', hover: '' };
  const moment = new Date(timestamp);
  const day = dayFormatOf(language).format(moment);
  const time = timeFormatOf(language).format(moment);
  const hover = `${day} ${timeWithSecondsFormatOf(language).format(moment)}`;
  return { text: isSameDay(moment, now) ? time : day, hover };
};
