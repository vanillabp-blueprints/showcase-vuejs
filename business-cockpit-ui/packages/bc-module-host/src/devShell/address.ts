export type EntryKind = 'tasks' | 'workflows';

/** The pages of the dev shell: the two parts of a module, the start page, the columns and the pages of the module. */
export type PageKind = EntryKind | 'start' | 'columns' | 'dev-shell-page';

export interface ShellAddress {
  kind: PageKind;
  id?: string;
}

/** The pages the developer switches between from the header, with the path each one opens. */
export const pagesOfHeader: { kind: PageKind; label: string; path: string }[] = [
  { kind: 'start', label: 'Start', path: '/' },
  { kind: 'tasks', label: 'User tasks', path: '/tasks' },
  { kind: 'workflows', label: 'Cases', path: '/workflows' },
  { kind: 'columns', label: 'Columns', path: '/columns' },
];

const START: ShellAddress = { kind: 'start' };

/** `/tasks/<id>`, `/workflows/<id>`, `/columns` and `/dev-shell-pages/<id>`; any other path is the start page. */
export function parseAddress(path: string): ShellAddress {
  const entry = /^\/(tasks|workflows)(?:\/([^/]+))?\/?$/.exec(path);
  if (entry) return { kind: entry[1] as EntryKind, id: entry[2] ? decodeURIComponent(entry[2]) : undefined };
  if (/^\/columns\/?$/.test(path)) return { kind: 'columns' };
  const page = /^\/dev-shell-pages\/([^/]+)\/?$/.exec(path);
  return page ? { kind: 'dev-shell-page', id: decodeURIComponent(page[1]) } : START;
}

export const isEntryKind = (kind: PageKind): kind is EntryKind => kind === 'tasks' || kind === 'workflows';

export const addressOf = (kind: EntryKind, id: string): string => (id === '' ? `/${kind}` : `/${kind}/${encodeURIComponent(id)}`);

export const addressOfDevShellPage = (id: string): string => `/dev-shell-pages/${encodeURIComponent(id)}`;
