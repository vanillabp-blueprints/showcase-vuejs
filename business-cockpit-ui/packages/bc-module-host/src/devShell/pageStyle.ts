// The layout boxes of the page of a user task and of a case, with the same elements and rules as the cockpit.
export const pageStyle = `
.task-page, .case-page { display: flex; gap: var(--space-4); padding: var(--space-4); height: calc(100vh - 64px); box-sizing: border-box; }
.task-page .area:empty, .case-page .area:empty, .column:not(:has(.area > *)) { display: none; }
.area { display: grid; align-content: start; overflow: auto; min-height: 0; }
.area > * { grid-area: 1 / 1; min-width: 0; }
.area.all, .area.body { flex: 1; }
.column { display: flex; flex-direction: column; width: 24rem; max-width: 40%; }
.area.information { flex: 1; }
.dev-shell-page { padding: var(--space-4); }
.dev-shell-empty-cell { background: var(--bc-row-ended); text-align: center; }
.dev-shell-note { margin: 0; }
`;

// The page the cockpit draws with its design library: the text of the theme on its background, and the boxes around the main area.
// The Vue dev shell has them from the same design library; the other dev shells write them.
export const plainPageStyle = `
html { overflow-x: hidden; }
/* The controls of the browser follow the look too, as in the cockpit. */
:root { color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { color-scheme: dark; } }
body { margin: 0; background: var(--bg); color: color-mix(in srgb, var(--text-color) 87%, transparent); font-family: Roboto, sans-serif; font-size: 1rem; line-height: 1.5; }
.dev-shell-app { display: flex; }
.dev-shell-wrap { display: flex; flex-direction: column; flex: 1 1 auto; position: relative; max-width: 100%; }
`;

/** Puts a style text into the page once, under the id given. */
export function installStyle(id: string, text: string): void {
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = text;
  document.head.append(style);
}
