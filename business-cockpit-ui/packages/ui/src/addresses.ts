import { screenOf, type ScreenName } from './screens';
import { language, type Language } from './wording';

// The address of a screen in the given language; the id of a task or case comes in place of `:id`.
export const addressIn = (chosen: Language, name: ScreenName, id?: string): string => {
  const path = screenOf(name).paths[chosen];
  return id === undefined ? path : path.replace(':id', encodeURIComponent(id));
};

export const addressOf = (name: ScreenName, id?: string): string => addressIn(language.value, name, id);
