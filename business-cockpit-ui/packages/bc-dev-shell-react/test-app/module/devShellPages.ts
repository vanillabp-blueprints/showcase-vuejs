import type { DevShellPage } from '@acme/bc-dev-shell-react';
import ResetPage from './ResetPage';

export const devShellPages: DevShellPage[] = [{ id: 'reset-data', title: { en: 'Reset the data', de: 'Daten zurücksetzen' }, component: ResetPage }];
