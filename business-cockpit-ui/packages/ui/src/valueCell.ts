import type { User } from './generated/official-gui-api';
import { dateFormatterOf, numberFormatterOf } from './formatting';
import { textOf } from './taskColumns';
import { shortFormOf } from './userNames';
import type { Language } from './translation';

export type ValueCell = { text: string; align: 'left' | 'right'; hover?: string; whole?: string; fraction?: string };
type Words = { yes: string; no: string; columnNeedsType: string };

const noValue: ValueCell = { text: '', align: 'left' };

const decimalPartOf = (parts: Intl.NumberFormatPart[]) => {
  const at = parts.findIndex((part) => part.type === 'decimal');
  if (at < 0) return { whole: parts.map((part) => part.value).join(''), fraction: '' };
  return {
    whole: parts.slice(0, at).map((part) => part.value).join(''),
    fraction: parts.slice(at).map((part) => part.value).join(''),
  };
};

const timeFormatOf = (language: Language, withSeconds: boolean) =>
  new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', second: withSeconds ? '2-digit' : undefined, timeZone: 'UTC' });

const hasSeconds = (time: string): boolean => time.split(':').length > 2;

// The moment as the date, a space and the time: never the T of the ISO 8601 value.
const dateTimeCellOf = (value: string, language: Language): ValueCell => {
  const moment = new Date(value);
  const day = dateFormatterOf(language).format(moment);
  return {
    text: `${day} ${timeFormatOf(language, false).format(moment)}`,
    hover: `${day} ${timeFormatOf(language, true).format(moment)}`,
    align: 'left',
  };
};

const timeCellOf = (value: string, language: Language): ValueCell => {
  const moment = new Date(`1970-01-01T${value}Z`);
  const text = timeFormatOf(language, false).format(moment);
  return { text, align: 'left', hover: hasSeconds(value) ? timeFormatOf(language, true).format(moment) : undefined };
};

const personCellOf = (person: User): ValueCell => ({
  text: person.displayShort ?? person.email ?? person.id,
  align: 'left',
  hover: [person.display, '', person.id, person.email].filter((line) => line !== undefined).join('\n'),
});

const valueOnlyCellOf = (value: unknown, language: Language, words: Words): ValueCell => {
  if (typeof value === 'number') {
    const { whole, fraction } = decimalPartOf(numberFormatterOf(language).formatToParts(value));
    return { text: whole + fraction, align: 'right', whole, fraction };
  }
  if (typeof value === 'boolean') return { text: value ? words.yes : words.no, align: 'right' };
  if (typeof value === 'string') return { text: value, align: 'left' };
  if (typeof value === 'object' && value !== null) return { text: words.columnNeedsType, align: 'left' };
  return noValue;
};

// What the column says its value is decides how it is drawn; without a type it is drawn as a plain value.
export const valueCellOf = (value: unknown, language: Language, words: Words, type?: string): ValueCell => {
  if (value === undefined || value === null) return noValue;
  if (type === 'i18n' && typeof value === 'object') return { text: textOf(value as Record<string, string>, language), align: 'left' };
  if (type === 'person' && typeof value === 'object') return personCellOf(value as User);
  if (type === 'date' && typeof value === 'string') return { text: dateFormatterOf(language).format(new Date(value)), align: 'left' };
  if (type === 'date-time' && typeof value === 'string') return dateTimeCellOf(value, language);
  if (type === 'time' && typeof value === 'string') return timeCellOf(value, language);
  return valueOnlyCellOf(value, language, words);
};

// The room a column gives the decimal mark and what follows it, so that the marks of all its rows stand in one line.
export const fractionWidthOf = (cells: ValueCell[]): number => Math.max(0, ...cells.map((cell) => cell.fraction?.length ?? 0));
