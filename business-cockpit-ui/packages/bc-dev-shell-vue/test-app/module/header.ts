import type { BcPageParts } from '@acme/bc-module-kit';
import { headerButtonName } from './names';

export const header = (): BcPageParts[] => [{ entry: 'Header', element: headerButtonName }];
