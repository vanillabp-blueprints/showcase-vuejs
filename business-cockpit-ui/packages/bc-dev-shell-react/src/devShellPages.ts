import type { ComponentType } from 'react';
import type { GuiApiData } from '@acme/bc-module-kit';
import type { DevShellPage as DevShellPageOf } from '@acme/bc-module-host';

/** A page only the dev shell shows; its component is drawn by the dev shell itself, with the properties `currentUser` and `language`. */
export type DevShellPage = DevShellPageOf<ComponentType<{ currentUser?: GuiApiData; language: string }>>;
