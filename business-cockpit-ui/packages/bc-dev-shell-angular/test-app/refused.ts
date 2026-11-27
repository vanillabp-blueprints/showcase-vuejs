import '@acme/bc-theme/src/tokens.css';
import { startDevShell } from '@acme/bc-dev-shell-angular';
import { ResetPage } from './module/reset-page';

// The same id twice, and an id that is no short name: the dev shell stops with a note.
const devShellPages = [
  { id: 'reset-data', title: { en: 'Reset' }, component: ResetPage },
  { id: 'reset-data', title: { en: 'Reset again' }, component: ResetPage },
  { id: 'Not A Name', title: { en: 'Wrong' }, component: ResetPage },
];

startDevShell(document.getElementById('app')!, { workflowModuleId: 'test-module', components: {}, devShellPages });
