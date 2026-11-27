export type EntryKind = 'tasks' | 'workflows';

export interface ShellAddress {
  kind: EntryKind;
  id?: string;
}

/** The two lists the developer switches between, with the path each one opens. */
export const kindsOfAddress: { kind: EntryKind; label: string; path: string }[] = [
  { kind: 'tasks', label: 'User tasks', path: '/tasks' },
  { kind: 'workflows', label: 'Cases', path: '/workflows' },
];

/** `/tasks/<id>` and `/workflows/<id>`; any other path is the list of user tasks. */
export function parseAddress(path: string): ShellAddress {
  const match = /^\/(tasks|workflows)(?:\/([^/]+))?\/?$/.exec(path);
  return match ? { kind: match[1] as EntryKind, id: match[2] ? decodeURIComponent(match[2]) : undefined } : { kind: 'tasks' };
}

export const addressOf = (kind: EntryKind, id: string): string => (id === '' ? `/${kind}` : `/${kind}/${encodeURIComponent(id)}`);
