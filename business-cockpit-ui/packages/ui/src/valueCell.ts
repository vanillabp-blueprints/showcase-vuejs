import { numberFormatterOf } from './formatting';
import type { Language } from './translation';

export type ValueCell = { text: string; align: 'left' | 'right'; whole?: string; fraction?: string };

const noValue: ValueCell = { text: '', align: 'left' };

const decimalPartOf = (parts: Intl.NumberFormatPart[]) => {
  const at = parts.findIndex((part) => part.type === 'decimal');
  if (at < 0) return { whole: parts.map((part) => part.value).join(''), fraction: '' };
  return {
    whole: parts.slice(0, at).map((part) => part.value).join(''),
    fraction: parts.slice(at).map((part) => part.value).join(''),
  };
};

// Text stays as it is, a number follows the language, a boolean is the words of the user interface.
export const valueCellOf = (value: unknown, language: Language, words: { yes: string; no: string }): ValueCell => {
  if (typeof value === 'number') {
    const { whole, fraction } = decimalPartOf(numberFormatterOf(language).formatToParts(value));
    return { text: whole + fraction, align: 'right', whole, fraction };
  }
  if (typeof value === 'boolean') return { text: value ? words.yes : words.no, align: 'right' };
  if (typeof value === 'string') return { text: value, align: 'left' };
  return noValue;
};

// The room a column gives the decimal mark and what follows it, so that the marks of all its rows stand in one line.
export const fractionWidthOf = (cells: ValueCell[]): number => Math.max(0, ...cells.map((cell) => cell.fraction?.length ?? 0));
