// The layout boxes of the page of a user task and of a case, with the same elements and rules as the cockpit.
const shellStyle = `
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
.dev-shell-header-controls { display: flex; align-items: center; gap: var(--space-3); margin-left: var(--space-4); }
.dev-shell-entry { width: 16rem; }
.dev-shell-language, .dev-shell-user { width: 10rem; margin-left: var(--space-3); }
.dev-shell-header-parts { display: flex; align-items: center; gap: var(--space-2); margin-left: var(--space-4); }
`;

/** Puts the layout rules into the page once. */
export function installShellStyle(): void {
  if (document.getElementById('dev-shell-style')) return;
  const style = document.createElement('style');
  style.id = 'dev-shell-style';
  style.textContent = shellStyle;
  document.head.append(style);
}
