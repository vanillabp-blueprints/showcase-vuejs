import { ref, watch } from 'vue';
import { settings } from './settings';
import { settingKeyOf } from './settingsService';
import { vuetify } from './vuetify';

export type ThemeChoice = 'system' | 'light' | 'dark';

export const themeChoices: ThemeChoice[] = ['system', 'light', 'dark'];

export const themeSettingKey = settingKeyOf('theme');

export const themeChoice = ref<ThemeChoice>('system');

const isThemeChoice = (value: unknown): value is ThemeChoice => themeChoices.includes(value as ThemeChoice);

// Light and dark are told to the design tokens and to Vuetify; system leaves both to the operating system.
const showTheme = (choice: ThemeChoice): void => {
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  vuetify.theme.change(choice);
};

// The choice of the user holds in every browser, so it is a setting on the server.
export const useTheThemeOfTheUser = async (): Promise<void> => {
  const chosen = await settings.get(themeSettingKey).catch(() => undefined);
  if (isThemeChoice(chosen)) themeChoice.value = chosen;
  showTheme(themeChoice.value);
  watch(themeChoice, (changed) => {
    showTheme(changed);
    settings.set(themeSettingKey, changed);
  });
};
