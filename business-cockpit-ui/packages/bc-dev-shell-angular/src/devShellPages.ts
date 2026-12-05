import type { Type } from '@angular/core';
import type { DevShellPage as DevShellPageOf } from '@acme/bc-module-host';

/** A page only the dev shell shows; its component is drawn by the dev shell itself, with the inputs `currentUser` and `language`. */
export type DevShellPage = DevShellPageOf<Type<unknown>>;
