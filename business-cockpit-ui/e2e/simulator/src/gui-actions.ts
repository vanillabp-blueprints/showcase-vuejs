// What a user does through the GUI API at the simulator: the actions on user tasks and cases, the search for persons and
// words, and the settings. The simulator keeps all of it in memory.
import type { NotificationConfiguration, UserTask, Workflow } from '../../../packages/ui/src/generated/official-gui-api/types.gen.ts';
import type { GroupHierarchyOfUser } from '../../../packages/ui/src/generated/cockpit-gui-api/types.gen.ts';

export interface Person {
  id: string;
  display: string;
  displayShort: string;
  email?: string;
}

/** What an action answers: a status, and JSON, a line of text or nothing. */
export interface Answer {
  status: number;
  json?: unknown;
  text?: string;
}

export interface GuiRequest {
  method: string;
  /** The path below the base path of the GUI API. */
  path: string;
  query: URLSearchParams;
  /** Whoever the login cookie names. `undefined` without a login. */
  userId: string | undefined;
  body: () => Promise<Record<string, any>>;
}

export interface GuiData {
  userTasks: Map<string, UserTask>;
  workflows: Map<string, Workflow>;
  persons: Person[];
  personOf: (id: string) => Person;
  groupHierarchyOf: (userId: string) => GroupHierarchyOfUser;
}

const unknownRecord: Answer = { status: 404 };
const done: Answer = { status: 200 };
const refused = (text: string): Answer => ({ status: 409, text });

const allTexts = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(allTexts) : [];

export function createGuiActions({ userTasks, workflows, persons, personOf, groupHierarchyOf }: GuiData): (request: GuiRequest) => Promise<Answer | undefined> {
  const settings = new Map<string, unknown>();
  const notificationConfigurations = new Map<string, NotificationConfiguration>();
  const recipients = new Map<string, Record<string, string>>();

  const whyNobodyMayWorkOn = (task: UserTask): string | undefined =>
    task.endedAt ? 'The user task has ended.' : task.suspendedAt ? 'The user task is suspended.' : undefined;
  const whyTheRecordIsClosed = (record: { endedAt?: string }): string | undefined => (record.endedAt ? 'It has ended.' : undefined);

  // One record which is not known is answered with 404. In a list of ids an unknown one is left out without a word, and one
  // record which refuses the change stops it for all of them.
  const change = <T extends { id: string }>(records: Map<string, T>, ids: string[], isList: boolean, changed: (record: T) => T, whyNot: (record: T) => string | undefined = () => undefined): Answer => {
    const found = ids.flatMap((id) => records.get(id) ?? []);
    if (!isList && found.length === 0) return unknownRecord;
    const reason = found.map(whyNot).find(Boolean);
    if (reason) return refused(reason);
    found.forEach((record) => records.set(record.id, changed(record)));
    return isList ? done : { status: 200, json: records.get(ids[0]) };
  };

  const claimed = (userId: string | undefined, unclaim: boolean) => (task: UserTask): UserTask => ({ ...task, assignee: unclaim || !userId ? undefined : personOf(userId) });

  const withCandidate = (userId: string, unassign: boolean) => (task: UserTask): UserTask => {
    const others = (task.candidateUsers ?? []).filter((person) => person.id !== userId);
    return { ...task, candidateUsers: unassign ? others : [...others, personOf(userId)] };
  };

  const suggestions = (records: Iterable<unknown>, query: string): Answer => {
    const counts = new Map<string, number>();
    for (const record of records) {
      const words = new Set(allTexts(record).flatMap((text) => text.split(/\s+/)).filter((word) => word.toLowerCase().startsWith(query.toLowerCase())));
      for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    return { status: 200, json: { result: [...counts].map(([item, count]) => ({ item, count })) } };
  };

  const actionOnTasks = async (action: string, ids: string[], isList: boolean, { query, userId, body }: GuiRequest): Promise<Answer | undefined> => {
    if (action === 'mark-as-read') {
      return change(userTasks, ids, isList, (task) => ({ ...task, read: query.get('unread') === 'true' ? undefined : new Date().toISOString() }));
    }
    if (action === 'claim') return change(userTasks, ids, isList, claimed(userId, query.get('unclaim') === 'true'), whyNobodyMayWorkOn);
    if (action === 'assign') return change(userTasks, ids, isList, withCandidate(query.get('userId') ?? '', query.get('unassign') === 'true'), whyNobodyMayWorkOn);
    if (action === 'follow-up-date') {
      const { timestamp } = await body();
      return change(userTasks, ids, isList, (task) => ({ ...task, followUpDate: timestamp ?? undefined }), whyTheRecordIsClosed);
    }
    return undefined;
  };

  const settingOfTheUser = async (key: string, { method, userId, body }: GuiRequest): Promise<Answer | undefined> => {
    if (!userId) return { status: 401 };
    if (!/^[\w:-]{1,200}$/.test(key)) return { status: 400 };
    const ownKey = `${userId}/${key}`;
    if (method === 'GET') return settings.has(ownKey) ? { status: 200, json: settings.get(ownKey) } : unknownRecord;
    if (method === 'PUT') settings.set(ownKey, await body());
    else if (method === 'DELETE') settings.delete(ownKey);
    else return undefined;
    return { status: 204 };
  };

  // Every user has one channel, the e-mail address.
  const notifications = async (what: string, { method, userId, body }: GuiRequest): Promise<Answer | undefined> => {
    if (!userId) return { status: 401 };
    if (method === 'GET' && what === 'media') return { status: 200, json: [{ type: 'email', name: { en: 'E-mail', de: 'E-Mail' } }] };
    if (method === 'GET' && what === 'config') return { status: 200, json: notificationConfigurations.get(userId) ?? {} };
    if (method === 'PUT' && what === 'config') {
      notificationConfigurations.set(userId, await body());
      return done;
    }
    if (method === 'GET' && what === 'recipient-config') {
      const value = recipients.get(userId)?.emailAddress ?? personOf(userId).email;
      return { status: 200, json: [{ medium: 'email', name: { en: 'E-mail' }, values: [{ type: 'emailAddress', title: { en: 'Address' }, value }] }] };
    }
    if (method === 'PUT' && what === 'recipient-config/email') {
      const values = await body();
      if (!/^[^\s@,]+@[^\s@,]+$/.test(values.emailAddress ?? '')) return { status: 400, text: 'This is not one e-mail address.' };
      recipients.set(userId, values);
      return done;
    }
    if (method === 'GET' && what === 'workflows') {
      const kinds = [...userTasks.values()].map(({ workflowModuleId, bpmnProcessId, workflowTitle }) => [`${workflowModuleId}#${bpmnProcessId}`, { workflowModuleId, bpmnProcessId, workflowTitle }] as const);
      return { status: 200, json: [...new Map(kinds).values()] };
    }
    return undefined;
  };

  const personsFoundBy = (query: string, limit: number) =>
    persons.filter((person) => allTexts(person).some((text) => text.toLowerCase().includes(query.toLowerCase()))).slice(0, limit);

  /** Answers what it knows. `undefined` leaves the request to the rest of the simulator. */
  return async (request) => {
    const { method, path, query } = request;
    const setting = /^\/app\/current-user\/settings\/([^/]+)$/.exec(path);
    if (setting) return settingOfTheUser(decodeURIComponent(setting[1]), request);
    if (method === 'GET' && path === '/app/current-user/group-hierarchy') return request.userId ? { status: 200, json: groupHierarchyOf(request.userId) } : { status: 401 };
    if (path.startsWith('/notifications/')) return notifications(path.slice('/notifications/'.length), request);
    if (method === 'POST' && path === '/user') return { status: 200, json: { users: personsFoundBy(query.get('query') ?? '', Number(query.get('limit') ?? 20)) } };
    if (method === 'OPTIONS' && path === '/usertask') return suggestions(userTasks.values(), query.get('query') ?? '');
    if (method === 'OPTIONS' && path === '/workflow') return suggestions(workflows.values(), query.get('query') ?? '');

    const action = method === 'PATCH' ? /^\/(usertask|workflow)(?:\/([^/]+))?\/([a-z-]+)$/.exec(path) : null;
    if (!action) return undefined;
    const [, kind, id, name] = action;
    const isList = id === undefined;
    const body = isList || name === 'note' ? await request.body() : {};
    const ids: string[] = isList ? (body.userTaskIds ?? body.workflowIds ?? []) : [decodeURIComponent(id)];
    if (name === 'note') {
      const noted = <T extends object>(record: T): T => ({ ...record, note: body.text || undefined });
      return kind === 'usertask' ? change(userTasks, ids, isList, noted, whyTheRecordIsClosed) : change(workflows, ids, isList, noted, whyTheRecordIsClosed);
    }
    return kind === 'usertask' ? actionOnTasks(name, ids, isList, request) : undefined;
  };
}
