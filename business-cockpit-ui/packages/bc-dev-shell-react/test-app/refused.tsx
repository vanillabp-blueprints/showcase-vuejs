import '@acme/bc-theme/src/tokens.css';
import { createRoot } from 'react-dom/client';
import { DevShellApp } from '@acme/bc-dev-shell-react';
import ResetPage from './module/ResetPage';

// The same id twice, and an id that is no short name: the dev shell stops with a note.
const devShellPages = [
  { id: 'reset-data', title: { en: 'Reset' }, component: ResetPage },
  { id: 'reset-data', title: { en: 'Reset again' }, component: ResetPage },
  { id: 'Not A Name', title: { en: 'Wrong' }, component: ResetPage },
];

createRoot(document.getElementById('app')!).render(<DevShellApp workflowModuleId="test-module" components={{}} devShellPages={devShellPages} />);
