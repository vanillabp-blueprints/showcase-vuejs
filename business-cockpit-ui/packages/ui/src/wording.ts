import { ref, watch } from 'vue';
import { de } from './locales/de';
import { en } from './locales/en';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { languageSettingKey, settings } from './settings';
import { defaultLanguage, translationOf, type Language, type TextKey, type Texts } from './translation';

export type { Language };

const knownLanguages: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
];

// The server names the languages it offers; without a name only the default language is offered.
export const languages = ref(knownLanguages.filter(({ code }) => code === defaultLanguage));

export const offerLanguages = (named: unknown): void => {
  const codes = typeof named === 'string' ? named.split(',').map((code) => code.trim()) : [];
  languages.value = knownLanguages.filter(({ code }) => code === defaultLanguage || codes.includes(code));
};

// The one word for a business case is the answer to the interview: Case, Vorgang, Dossier, Caso.
const languageFiles = { en, de, fr, es };

// The user interface starts in the default language, whatever language the browser has.
export const language = ref<Language>(defaultLanguage);

export const texts = (): Texts =>
  new Proxy({} as Texts, { get: (_, key) => translationOf(languageFiles, language.value, key as TextKey) });

const isLanguage = (value: unknown): value is Language => languages.value.some((choice) => choice.code === value);

// The language of the user holds in every browser, so it is a setting on the server.
export const useTheLanguageOfTheUser = async (): Promise<void> => {
  const chosen = await settings.get(languageSettingKey).catch(() => undefined);
  if (isLanguage(chosen)) language.value = chosen;
  watch(language, (changed) => settings.set(languageSettingKey, changed));
};
