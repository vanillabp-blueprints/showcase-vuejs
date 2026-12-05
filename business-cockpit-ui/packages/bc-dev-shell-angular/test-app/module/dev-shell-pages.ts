import type { DevShellPage } from '@acme/bc-dev-shell-angular';
import { ResetPage } from './reset-page';

export const devShellPages: DevShellPage[] = [{ id: 'reset-data', title: { en: 'Reset the data', de: 'Daten zurücksetzen' }, component: ResetPage }];
