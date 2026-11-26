import { expect, test } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { translationOf } from '../src/translation';

const files = {
  en: { cases: 'Cases', logout: 'Log out' },
  de: { cases: 'Vorgänge' },
  fr: {},
  es: { logout: 'Cerrar sesión' },
};

test('I18N-001 the texts are in one file per language', () => {
  const found = readdirSync(new URL('../src/locales', import.meta.url)).sort();
  expect(found).toEqual(['de.ts', 'en.ts', 'es.ts', 'fr.ts']);
});

test('I18N-004 a missing translation falls back to the default language', () => {
  expect(translationOf(files, 'de', 'logout')).toBe('Log out');
  expect(translationOf(files, 'fr', 'cases')).toBe('Cases');
  expect(translationOf(files, 'de', 'cases')).toBe('Vorgänge');
});

test('I18N-004 without the default language the first language there is answers', () => {
  const withoutDefault = { en: {}, de: { cases: 'Vorgänge' }, fr: { cases: 'Dossiers' }, es: {} };
  expect(translationOf(withoutDefault, 'es', 'cases')).toBe('Vorgänge');
});
