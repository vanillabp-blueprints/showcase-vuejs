import { ref } from 'vue';
import { de } from './locales/de';
import { en } from './locales/en';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { defaultLanguage, translationOf, type Language, type TextKey, type Texts } from './translation';

export type { Language };

export const languages: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
];

// The one word for a business case is the answer to the interview: Case, Vorgang, Dossier, Caso.
const languageFiles = { en, de, fr, es };

// The user interface starts in the default language, whatever language the browser has.
export const language = ref<Language>(defaultLanguage);

export const texts = (): Texts =>
  new Proxy({} as Texts, { get: (_, key) => translationOf(languageFiles, language.value, key as TextKey) });
