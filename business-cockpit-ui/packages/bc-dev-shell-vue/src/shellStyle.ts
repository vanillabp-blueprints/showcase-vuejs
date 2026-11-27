import { installStyle, pageStyle } from '@acme/bc-module-host';

// The layout boxes are the cockpit's, shared by every dev shell; the rest is the header of the Vue shell.
const headerStyle = `
.dev-shell-header-controls { display: flex; align-items: center; gap: var(--space-3); margin-left: var(--space-4); }
.dev-shell-entry { width: 16rem; }
.dev-shell-language, .dev-shell-user { width: 10rem; margin-left: var(--space-3); }
.dev-shell-header-parts { display: flex; align-items: center; gap: var(--space-2); margin-left: var(--space-4); }
`;

/** Puts the layout rules into the page once. */
export const installShellStyle = (): void => installStyle('dev-shell-style', pageStyle + headerStyle);
