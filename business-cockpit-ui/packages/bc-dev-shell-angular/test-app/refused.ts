import { ResetPage } from './module/reset-page';

// The same id twice, and an id that is no short name: the dev shell stops with a note.
export const refusedDevShellPages = [
  { id: 'reset-data', title: { en: 'Reset' }, component: ResetPage },
  { id: 'reset-data', title: { en: 'Reset again' }, component: ResetPage },
  { id: 'Not A Name', title: { en: 'Wrong' }, component: ResetPage },
];
