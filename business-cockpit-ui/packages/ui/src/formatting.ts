import type { Language } from './translation';

// One formatter per language, made when first asked for, so a switch of the language needs no setup.
const formatterCache = <Formatter>(make: (language: Language) => Formatter) => {
  const made = new Map<Language, Formatter>();
  return (language: Language): Formatter => {
    if (!made.has(language)) made.set(language, make(language));
    return made.get(language)!;
  };
};

export const numberFormatterOf = formatterCache((language) => new Intl.NumberFormat(language));

export const dateFormatterOf = formatterCache(
  (language) => new Intl.DateTimeFormat(language, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' }),
);
