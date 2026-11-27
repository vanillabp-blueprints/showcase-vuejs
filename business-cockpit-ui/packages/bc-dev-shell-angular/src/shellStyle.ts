import { installStyle, pageStyle } from '@acme/bc-module-host';

// The header looks like the app bar of the cockpit: the surface colour of the design system, a border below, 64px high.
const headerStyle = `
body { margin: 0; background: var(--bg); color: var(--text-color); font-family: system-ui, sans-serif; }
.dev-shell-bar { display: flex; align-items: center; gap: var(--space-4); box-sizing: border-box; height: 64px; padding: 0 var(--space-4); background: var(--bg); border-bottom: 1px solid var(--border); }
.dev-shell-title { font-weight: 600; }
.dev-shell-header-controls { display: flex; align-items: center; gap: var(--space-3); }
.dev-shell-header-controls a { color: inherit; text-decoration: none; padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); }
.dev-shell-header-controls a[aria-current="page"] { background: var(--surface-accent); }
.dev-shell-header-parts { display: flex; align-items: center; gap: var(--space-2); }
.dev-shell-spacer { flex: 1; }
.dev-shell-entry { position: relative; width: 16rem; }
.dev-shell-entry input { width: 100%; box-sizing: border-box; padding: var(--space-2) var(--space-3); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg); color: inherit; }
.dev-shell-entry ul { position: absolute; z-index: 10; margin: 0; padding: 0; list-style: none; width: 100%; max-height: 24rem; overflow: auto; background: var(--bg); border: 1px solid var(--border); box-shadow: var(--shadow-2); }
.dev-shell-entry li, .dev-shell-entry button { display: block; width: 100%; box-sizing: border-box; padding: var(--space-2) var(--space-3); text-align: left; background: none; border: 0; color: inherit; cursor: pointer; }
.dev-shell-entry li:hover, .dev-shell-entry button:hover { background: var(--surface-accent); }
.dev-shell-user, .dev-shell-language { padding: var(--space-2); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg); color: inherit; }
.dev-shell-columns-table { border-collapse: collapse; }
.dev-shell-columns-table th, .dev-shell-columns-table td { padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border); text-align: left; }
.dev-shell-empty-cell { color: #B00020; background: #FDECEA; }
.dev-shell-refusal { padding: var(--space-4); color: #B00020; }
.toasts { position: fixed; bottom: var(--space-4); left: 50%; transform: translateX(-50%); display: grid; gap: var(--space-2); z-index: 100; }
.dev-shell-toast { padding: var(--space-3) var(--space-4); border-radius: var(--radius-sm); box-shadow: var(--shadow-2); cursor: pointer; color: #FFFFFF; background: #1976D2; }
.dev-shell-toast[data-level="success"] { background: #4CAF50; }
.dev-shell-toast[data-level="warning"] { background: #FB8C00; }
.dev-shell-toast[data-level="error"] { background: #B00020; }
.dev-shell-dialog { border: 0; border-radius: var(--radius-md); padding: var(--space-4); max-width: 640px; width: 100%; background: var(--bg); color: inherit; }
`;

/** Puts the layout rules into the page once. */
export const installShellStyle = (): void => installStyle('dev-shell-style', pageStyle + headerStyle);
