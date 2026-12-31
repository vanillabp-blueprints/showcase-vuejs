import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import type { AppInformation } from '../../../packages/ui/src/generated/cockpit-gui-api/types.gen.ts';
import type { UserTask, WorkflowModules, Workflow } from '../../../packages/ui/src/generated/official-gui-api/types.gen.ts';
import { createGuiActions, type Answer, type Person } from './gui-actions.ts';
import { bpmsOperations, refusalOf } from './specs.ts';

const guiApiPath = '/gui/api/v1';
const officialGuiApiPath = '/official-api/gui/api/v1';
const contentTypes: Record<string, string> = { '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.txt': 'text/plain' };
const devShellUserPath = '/dev-shell/user';
const simulatorApiPath = '/simulator-api';
const updateStreamPingMilliseconds = 15_000;

interface GroupHierarchy {
  group: string;
  targets: string[];
}

interface RegisteredWorkflowModule {
  id: string;
  /** What the module registered; the cockpit hands out `/wm/<id>` for it, and nothing if the module registered none. */
  uri: string | undefined;
  /** Counts the registrations of the module, the first is 0. */
  version: number;
  accessibleToGroups: string[];
  groupHierarchy: GroupHierarchy[];
}

/** A report of the BPMS API: the body of the request, which the schema of the file has checked. */
type Report = Record<string, any>;

type EndReason = 'COMPLETED' | 'CANCELLED';

interface ChosenUser {
  id: string;
  groups: string[];
}

/** A pretend user of the dev shell: the entry of its user choice, and the groups which become its rights. */
export interface PretendUser {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  groups: string[];
}

const loginCookieName = 'bc';
// The secret is in plain text: the token has the right shape, it protects nothing.
const secretOfToken = 'dev-shell-simulator-secret';

/**
 * The users of the dev shell: the ones of the blueprints, as their dev-shell-simulator.yaml files name them, the ones of the
 * loan service in showcase-package, and two of the cockpit alone. Several applications know the same user with other
 * groups, and all of them report to this one cockpit, so such a user has the groups of all of them together.
 * keycloak/realm.json of the backend holds the same users, and a test compares both.
 */
export const defaultUsers: PretendUser[] = [
  { id: 'john', email: 'john@example.com', firstName: 'John', lastName: 'Jaeger', groups: ['ADMIN', 'RISK_ASSESSMENT', 'CUSTOMER_SERVICE'] },
  { id: 'jane', email: 'jane@doe.com', firstName: 'Jane', lastName: 'Doe', groups: ['RISK_ASSESSMENT', 'LOAN_OFFICERS', 'LOAN_APPROVAL'] },
  { id: 'joe', email: 'joe@doe.com', firstName: 'Joe', lastName: 'Doe', groups: ['ADMIN'] },
  { id: 'mary', email: 'mary@doe.com', firstName: 'Mary', lastName: 'Doe', groups: ['LOAN_APPROVAL_USERS'] },
  { id: 'alice', email: 'alice@example.com', firstName: 'Alice', lastName: 'Adler', groups: ['LOAN_APPROVAL_REQUEST_LOAN', 'LOAN_APPROVAL_CALL_CUSTOMER', 'ADVISORS'] },
  { id: 'erin', email: 'erin@example.com', firstName: 'Erin', lastName: 'Engel', groups: ['LOAN_APPROVAL_REQUEST_LOAN', 'LOAN_APPROVAL_CALL_CUSTOMER', 'ADVISORS'] },
  { id: 'lea', email: 'lea@example.com', firstName: 'Lea', lastName: 'Lang', groups: ['LOAN_APPROVAL_CHANGE_ADVISOR', 'TEAM_LEADS'] },
  { id: 'bob', email: 'bob@example.com', firstName: 'Bob', lastName: 'Berger', groups: ['LOAN_APPROVAL_ASSESS_RISK', 'RISK_TEAM'] },
  { id: 'carol', email: 'carol@example.com', firstName: 'Carol', lastName: 'Cerny', groups: ['LOAN_APPROVAL_ASSESS_RISK', 'LOAN_APPROVAL_APPROVE_LOAN', 'RISK_TEAM', 'APPROVERS'] },
  { id: 'dave', email: 'dave@example.com', firstName: 'Dave', lastName: 'Doppler', groups: ['LOAN_APPROVAL_APPROVE_LOAN', 'APPROVERS'] },
  { id: 'clerk', email: 'clerk@acme.example', firstName: 'Clara', lastName: 'Clerk', groups: ['clerks'] },
  { id: 'officer', email: 'officer@acme.example', firstName: 'Olga', lastName: 'Officer', groups: ['LOAN_OFFICERS'] },
  { id: 'visitor', email: 'visitor@acme.example', firstName: 'Victor', lastName: 'Visitor', groups: [] },
  { id: 'frank', email: 'frank@example.com', firstName: 'Frank', lastName: 'Fink', groups: ['BACK_OFFICE'] },
  { id: 'grace', email: 'grace@example.com', firstName: 'Grace', lastName: 'Gruber', groups: ['RISK_MANAGERS'] },
];

const base64Url = (value: string) => Buffer.from(value).toString('base64url');
const signatureOf = (content: string) => createHmac('sha256', secretOfToken).update(content).digest('base64url');

const tokenOf = (user: ChosenUser): string => {
  const content = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' })) + '.' + base64Url(JSON.stringify({ sub: user.id, groups: user.groups, iat: Math.floor(Date.now() / 1000) }));
  return content + '.' + signatureOf(content);
};

/** The user a valid token names; `undefined` for a token the simulator did not sign. */
const userOfToken = (token: string): ChosenUser | undefined => {
  const [header, payload, signature] = token.split('.');
  if (signature === undefined || signatureOf(header + '.' + payload) !== signature) return undefined;
  const { sub, groups } = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return { id: sub, groups };
};

const cookieValueOf = (request: IncomingMessage, name: string): string | undefined =>
  (request.headers.cookie ?? '').split(';').map((pair) => pair.trim().split('=')).find(([key]) => key === name)?.[1];

// The titles of application.yaml of the backend, so a test which names one passes there as well.
const appInformation: AppInformation = {
  titleShort: 'Cockpit',
  titleLong: 'Business Cockpit',
  version: 'simulator',
  additionalProperties: { languages: 'en,de,fr,es' },
};

const anonymousUser: ChosenUser = { id: 'anonymous', groups: [] };

export interface Simulator {
  listen(port: number, host?: string): Promise<number>;
  close(): Promise<void>;
  /** Sends an event to every open update stream, the way the cockpit does when data changes. */
  sendUpdate(eventName: string, payload: unknown): void;
}

const newestFirst = (a: { createdAt: string }, b: { createdAt: string }) => b.createdAt.localeCompare(a.createdAt);

interface PagingRequest {
  pageNumber?: number;
  pageSize?: number;
  workflowModuleIds?: string[];
}

// Paging and sorting happen in memory, like in the dev shell simulator of VanillaBP.
function pageOf<T extends { createdAt: string; workflowModuleId: string }>(entries: T[], request: PagingRequest) {
  const inModules = entries.filter((entry) => !request.workflowModuleIds?.length || request.workflowModuleIds.includes(entry.workflowModuleId));
  const size = request.pageSize ?? 20;
  const number = request.pageNumber ?? 0;
  const sorted = [...inModules].sort(newestFirst);
  return {
    serverTimestamp: new Date().toISOString(),
    page: { totalElements: sorted.length, totalPages: Math.ceil(sorted.length / size), number, size },
    entries: sorted.slice(number * size, (number + 1) * size),
  };
}

export interface SimulatorOptions {
  /** A folder with the built modules, one folder per workflow module id; the simulator serves them below /wm/<id>/ to a request with the login cookie. */
  modulesFolder?: string;
}

export function createSimulator(users: PretendUser[] = defaultUsers, { modulesFolder }: SimulatorOptions = {}): Simulator {
  const workflowModules = new Map<string, RegisteredWorkflowModule>();
  const userTasks = new Map<string, UserTask>();
  const workflows = new Map<string, Workflow>();
  const openUpdateStreams = new Set<ServerResponse>();
  // The last report which created, updated or ended a user task, as the workflow module sent it.
  const lastReportsOfUserTasks = new Map<string, Report>();
  // When a suspension or an activation changed a record last: an older one does not change it again.
  const lastSuspensionChanges = new Map<string, number>();

  const answerJson = (response: ServerResponse, status: number, body: unknown) => {
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  };

  const readJsonBody = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString('utf8');
    return text === '' ? {} : JSON.parse(text);
  };

  const openUpdateStream = (response: ServerResponse) => {
    response.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    response.write(':open\n\n');
    openUpdateStreams.add(response);
    const ping = setInterval(() => response.write(':ping\n\n'), updateStreamPingMilliseconds);
    response.on('close', () => {
      clearInterval(ping);
      openUpdateStreams.delete(response);
    });
  };

  // The names as the user directory of the cockpit gives them.
  const personOf = (id: string): Person => {
    const { firstName, lastName, email } = users.find((user) => user.id === id) ?? {};
    return { id, display: firstName && lastName ? `${lastName}, ${firstName}` : id, displayShort: firstName && lastName ? `${lastName}, ${firstName[0]}.` : id, email };
  };
  const strings = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);
  const wmUriOf = (workflowModuleId: string) => (workflowModuleId === '' ? '' : `/wm/${workflowModuleId}`);

  // Only the fields a report carries replace the stored ones.
  const carried = (report: Report, names: string[]) => Object.fromEntries(names.filter((name) => report[name] !== undefined && report[name] !== null).map((name) => [name, report[name]]));

  const endOf = (kind: string, report: Report): { endedAt?: string; endReason?: EndReason } =>
    kind === 'completed' ? { endedAt: report.timestamp, endReason: 'COMPLETED' } : kind === 'cancelled' ? { endedAt: report.timestamp, endReason: 'CANCELLED' } : {};

  // A creation sets the start it reports. An end which comes first starts the record at its `createdAt`, or at its own time.
  const startOf = (kind: string, report: Report, existing?: { createdAt: string }) =>
    kind === 'created' ? report.timestamp : (existing?.createdAt ?? report.createdAt ?? report.timestamp);

  const userTaskFieldNames = [
    'comment', 'bpmnProcessId', 'bpmnProcessVersion', 'workflowTitle', 'workflowId', 'businessId', 'title', 'bpmnTaskId', 'taskDefinition',
    'taskDefinitionTitle', 'uiUriType', 'dueDate', 'followUpDate', 'details', 'detailsFulltextSearch', 'initiator',
  ];

  // The cockpit keeps a user task by its `userTaskId`. Who sees it is read from the report which creates the record, whatever its kind.
  const takeUserTaskReport = (kind: string, report: Report) => {
    const id = String(report.userTaskId);
    const existing = userTasks.get(id);
    const workflowModuleId = String(report.workflowModuleId ?? existing?.workflowModuleId ?? '');
    userTasks.set(id, {
      ...existing,
      ...carried(report, userTaskFieldNames),
      id,
      createdAt: startOf(kind, report, existing),
      updatedAt: report.timestamp,
      workflowModuleId,
      workflowModuleUri: wmUriOf(workflowModuleId),
      uiUri: report.uiUriPath,
      assignee: existing ? existing.assignee : report.assignee ? personOf(report.assignee) : undefined,
      candidateUsers: existing ? existing.candidateUsers : strings(report.candidateUsers).map(personOf),
      candidateGroups: existing ? existing.candidateGroups : strings(report.candidateGroups).map((group) => ({ id: group })),
      ...endOf(kind, report),
    } as UserTask);
    lastReportsOfUserTasks.set(id, report);
  };

  const takeWorkflowReport = (kind: string, report: Report) => {
    const id = String(report.workflowId);
    const existing = workflows.get(id);
    const workflowModuleId = String(report.workflowModuleId);
    workflows.set(id, {
      ...existing,
      ...carried(report, ['comment', 'bpmnProcessId', 'bpmnProcessVersion', 'businessId', 'title', 'uiUriType', 'details', 'detailsFulltextSearch']),
      id,
      createdAt: startOf(kind, report, existing),
      updatedAt: report.timestamp,
      initiator: report.initiator ? personOf(report.initiator) : existing?.initiator,
      workflowModuleId,
      workflowModuleUri: wmUriOf(workflowModuleId),
      uiUri: report.uiUriPath,
      title: report.title ?? existing?.title ?? {},
      accessibleToUsers: strings(report.accessibleToUsers).map(personOf),
      accessibleToGroups: strings(report.accessibleToGroups).map((group) => ({ id: group })),
      ...endOf(kind, report),
    } as Workflow);
  };

  // A suspension keeps the moment and the person of the first one. A report changes nothing for an unknown record, or where a younger suspension or activation was seen.
  const changeSuspension = <T extends { suspendedAt?: string; suspendedBy?: string }>(records: Map<string, T>, id: string, report: Report, suspend: boolean) => {
    const record = records.get(id);
    const moment = Date.parse(report.timestamp);
    if (!record || (lastSuspensionChanges.get(id) ?? -Infinity) > moment) return;
    lastSuspensionChanges.set(id, moment);
    if (suspend && record.suspendedAt) return;
    records.set(id, { ...record, suspendedAt: suspend ? report.timestamp : undefined, suspendedBy: report.initiator });
  };

  const registerWorkflowModule = (report: Report) => {
    const id = String(report.id);
    workflowModules.set(id, {
      id,
      uri: report.uri || undefined,
      version: workflowModules.has(id) ? workflowModules.get(id)!.version + 1 : 0,
      accessibleToGroups: strings(report.accessibleToGroups),
      groupHierarchy: Array.isArray(report.groupHierarchy) ? report.groupHierarchy.map((one: GroupHierarchy) => ({ group: one.group, targets: strings(one.targets) })) : [],
    });
  };

  // What the simulator does for each operation of the BPMS API file; an operation without an entry here is answered with 501.
  const handlersOfBpmsApi: Record<string, (report: Report) => void> = {
    registerWorkflowModule,
    userTaskCreatedEvent: (report) => takeUserTaskReport('created', report),
    userTaskUpdatedEvent: (report) => takeUserTaskReport('updated', report),
    userTaskCompletedEvent: (report) => takeUserTaskReport('completed', report),
    userTaskCancelledEvent: (report) => takeUserTaskReport('cancelled', report),
    userTaskSuspendedEvent: (report) => changeSuspension(userTasks, String(report.userTaskId), report, true),
    userTaskActivatedEvent: (report) => changeSuspension(userTasks, String(report.userTaskId), report, false),
    workflowCreatedEvent: (report) => takeWorkflowReport('created', report),
    workflowUpdatedEvent: (report) => takeWorkflowReport('updated', report),
    workflowCompletedEvent: (report) => takeWorkflowReport('completed', report),
    workflowCancelledEvent: (report) => takeWorkflowReport('cancelled', report),
    workflowSuspendedEvent: (report) => changeSuspension(workflows, String(report.workflowId), report, true),
    workflowActivatedEvent: (report) => changeSuspension(workflows, String(report.workflowId), report, false),
  };

  const answerText = (response: ServerResponse, status: number, text: string) => {
    response.writeHead(status, { 'content-type': 'text/plain' });
    response.end(text);
  };

  // Checks the report like the cockpit does: the rules of the schema, then that path and body name the same record.
  const takeBpmsReport = async (request: IncomingMessage, response: ServerResponse, operation: (typeof bpmsOperations)[number], parameters: string[]) => {
    const handler = handlersOfBpmsApi[operation.operationId];
    if (!handler) return answerText(response, 501, `The simulator does not know the operation ${operation.operationId}.`);
    let report: Report;
    try {
      report = await readJsonBody(request);
    } catch {
      return answerText(response, 400, 'The request is not valid: the body is no JSON.');
    }
    const refusal = refusalOf(operation.bodySchema!, report);
    if (refusal) return answerText(response, 400, refusal);
    const namesAnotherRecord = operation.parameterNames.some((name, index) => report[name] !== decodeURIComponent(parameters[index]));
    if (namesAnotherRecord) return answerText(response, 400, '');
    handler(report);
    answerJson(response, 200, {});
  };

  // As in the cockpit, an answer without a body says so with a length of 0.
  const answerWith = (response: ServerResponse, { status, json, text }: Answer) => {
    if (text !== undefined) return answerText(response, status, text);
    if (json !== undefined) return answerJson(response, status, json);
    response.writeHead(status, status === 204 ? {} : { 'content-length': '0' }).end();
  };

  // A module is served only to a request with the login of the cockpit, like the gateway of the cockpit does.
  const serveModuleFile = async (request: IncomingMessage, response: ServerResponse, path: string) => {
    const token = cookieValueOf(request, loginCookieName);
    if (!token || !userOfToken(token)) return answerJson(response, 401, { error: 'login first' });
    const file = normalize(join(modulesFolder!, decodeURIComponent(path.slice('/wm/'.length))));
    if (!file.startsWith(modulesFolder! + sep)) return answerJson(response, 404, { error: 'unknown file' });
    try {
      response.writeHead(200, { 'content-type': contentTypes[extname(file)] ?? 'application/octet-stream' }).end(await readFile(file));
    } catch {
      answerJson(response, 404, { error: 'unknown file ' + path });
    }
  };

  // The groups of a user and, as the cockpit does it, the groups the group hierarchies of all registered modules add to them.
  const groupsWithHierarchies = (groups: string[]): Set<string> => {
    const completed = new Set(groups);
    const hierarchies = [...workflowModules.values()].flatMap((module) => module.groupHierarchy);
    let size: number;
    do {
      size = completed.size;
      for (const { group, targets } of hierarchies) if (completed.has(group)) targets.forEach((target) => completed.add(target));
    } while (completed.size > size);
    return completed;
  };

  const groupHierarchyOf = (userId: string) => {
    const own = users.find((user) => user.id === userId)?.groups ?? [];
    const all = groupsWithHierarchies(own);
    return {
      givenByOrganisation: [...own].sort(),
      modules: [...workflowModules.values()]
        .filter((module) => module.groupHierarchy.length > 0)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map(({ id, groupHierarchy }) => ({
          workflowModuleId: id,
          entries: groupHierarchy
            .filter(({ group }) => all.has(group))
            .sort((a, b) => a.group.localeCompare(b.group))
            .map(({ group, targets }) => ({ group, givenByOrganisation: own.includes(group), targets: [...targets].sort() })),
        })),
    };
  };

  const answerOfTheUsersActions = createGuiActions({ userTasks, workflows, persons: users.map((user) => personOf(user.id)), personOf, groupHierarchyOf });

  // As the cockpit does: a module is for a user in one of its groups, and one which registered no groups is for nobody.
  const workflowModulesOfUser = (user: ChosenUser): WorkflowModules => {
    const groups = groupsWithHierarchies(user.groups);
    return {
      modules: [...workflowModules.values()]
        .filter((module) => module.accessibleToGroups.some((group) => groups.has(group)))
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((module) => ({ id: module.id, version: module.version, uri: module.uri ? wmUriOf(module.id) : (null as unknown as string) })),
    };
  };

  // A module a user may not see is unknown to that user, as in the real cockpit.
  const answerOfOneModule = (response: ServerResponse, id: string, user: ChosenUser) => {
    const module = workflowModulesOfUser(user).modules.find((visible) => visible.id === id);
    if (module) answerJson(response, 200, module);
    else answerJson(response, 404, { error: 'unknown module ' + id });
  };

  // The user is the one of the login cookie; a request without it is from nobody.
  const userOf = (request: IncomingMessage): ChosenUser => {
    const token = cookieValueOf(request, loginCookieName);
    return (token && userOfToken(token)) || anonymousUser;
  };

  const detailsOf = (user: PretendUser) => ({ id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, groups: user.groups });

  const signIn = (response: ServerResponse, user: ChosenUser) => {
    response.setHeader('set-cookie', `${loginCookieName}=${tokenOf(user)}; Path=/; HttpOnly; SameSite=Lax`);
    answerJson(response, 200, user);
  };

  const signOut = (response: ServerResponse) => {
    response.setHeader('set-cookie', `${loginCookieName}=; Path=/; Max-Age=0`);
    answerJson(response, 200, anonymousUser);
  };

  const chooseUser = (url: URL, response: ServerResponse) => {
    const id = decodeURIComponent(url.pathname.slice(devShellUserPath.length + 1));
    if (id === '') return answerJson(response, 400, { error: 'the id is empty' });
    if (id === '---') return signOut(response);
    const known = users.find((user) => user.id === id);
    if (known) return signIn(response, known);
    answerJson(response, 404, { error: 'unknown user ' + id });
  };

  // The calls of the simulator which belong to it alone: what a workflow module reported, and the modules a user sees without a login.
  const answerOfSimulatorApi = (url: URL, response: ServerResponse) => {
    const reportMatch = url.pathname.match(new RegExp('^' + simulatorApiPath + '/usertask/([^/]+)/report$'));
    if (reportMatch) {
      const report = lastReportsOfUserTasks.get(decodeURIComponent(reportMatch[1]));
      return report ? answerJson(response, 200, report) : answerJson(response, 404, { error: 'unknown user task' });
    }
    if (url.pathname === simulatorApiPath + '/workflow-module') {
      const id = url.searchParams.get('user');
      if (id === null) return answerJson(response, 400, { error: "the parameter 'user' is missing" });
      const user = users.find((one) => one.id === id);
      return user ? answerJson(response, 200, workflowModulesOfUser(user)) : answerJson(response, 404, { error: 'unknown user ' + id });
    }
    answerJson(response, 404, { error: 'the simulator does not know ' + url.pathname });
  };

  const answerOfUserDetails = (response: ServerResponse, user: ChosenUser) => {
    const known = users.find((one) => one.id === user.id);
    if (known) return answerJson(response, 200, detailsOf(known));
    answerJson(response, user === anonymousUser ? 404 : 200, user === anonymousUser ? { error: 'nobody is signed in' } : user);
  };

  const answerOfCurrentUser = (request: IncomingMessage, response: ServerResponse) => {
    const user = userOf(request);
    // As the cockpit does. The simulator 1.0.0 answers 200 without a body here, later releases answer 401.
    if (user === anonymousUser) return response.writeHead(401).end();
    answerJson(response, 200, {
      ...personOf(user.id),
      groups: user.groups.map((group) => ({ id: group })),
    });
  };

  const answerOfUsersCall = (request: IncomingMessage, response: ServerResponse, path: string) => {
    const rest = path.slice(devShellUserPath.length);
    if (rest === '/all/id') return answerJson(response, 200, users.map((user) => user.id));
    if (rest === '/all') return answerJson(response, 200, users.map(detailsOf));
    const signedIn = userOf(request);
    if (rest === '/') {
      if (signedIn === anonymousUser) return answerJson(response, 404, { error: 'nobody is signed in' });
      response.writeHead(200, { 'content-type': 'text/plain' }).end(signedIn.id);
      return;
    }
    if (rest === '/details') return answerOfUserDetails(response, signedIn);
    const known = users.find((user) => user.id === decodeURIComponent(rest.slice(1)));
    known ? answerJson(response, 200, detailsOf(known)) : answerJson(response, 404, { error: 'unknown user' });
  };

  const answerOfList = async (request: IncomingMessage, response: ServerResponse, kind: 'userTasks' | 'workflows') => {
    const { entries, ...paging } = pageOf([...(kind === 'userTasks' ? userTasks : workflows).values()], (await readJsonBody(request)) as PagingRequest);
    answerJson(response, 200, { ...paging, [kind]: entries });
  };

  // Every filter of a count asks for the number of all entries: the simulator knows no filters.
  const answerOfCount = async (request: IncomingMessage, response: ServerResponse, entries: Map<string, unknown>) => {
    const { filters = [] } = (await readJsonBody(request)) as { filters?: { key: string }[] };
    answerJson(response, 200, { serverTimestamp: new Date().toISOString(), counts: filters.map(({ key }) => ({ key, count: entries.size })) });
  };

  const answerOfOne = (response: ServerResponse, entries: Map<string, unknown>, id: string) =>
    entries.has(id) ? answerJson(response, 200, entries.get(id)) : answerJson(response, 404, { error: 'unknown id ' + id });

  const answerOfUserTasksOfWorkflow = async (request: IncomingMessage, response: ServerResponse, workflowId: string) => {
    await readJsonBody(request);
    if (!workflows.has(workflowId)) return answerJson(response, 404, { error: 'unknown workflow ' + workflowId });
    answerJson(response, 200, [...userTasks.values()].filter((userTask) => userTask.workflowId === workflowId).sort(newestFirst));
  };

  const answer = async (request: IncomingMessage, response: ServerResponse) => {
    const url = new URL(request.url ?? '/', 'http://simulator');
    const path = url.pathname;
    const method = request.method;

    if (method === 'GET' && path === guiApiPath + '/app/info') return answerJson(response, 200, appInformation);
    if (method === 'GET' && path === guiApiPath + '/updates') return openUpdateStream(response);
    // The cockpit user interface asks the official calls at the path of the cockpit, the dev shells below the prefix of the official API.
    const officialPrefix = [officialGuiApiPath, guiApiPath + '/current-user', guiApiPath].find((prefix) => path.startsWith(prefix + '/'));
    const officialPath = officialPrefix ? path.slice(officialPrefix.length) : undefined;
    if (method === 'GET' && modulesFolder && path.startsWith('/wm/')) return serveModuleFile(request, response, path);
    if (method === 'GET' && path.startsWith(simulatorApiPath + '/')) return answerOfSimulatorApi(url, response);
    for (const operation of bpmsOperations) {
      const match = method === operation.method ? path.match(operation.pattern) : null;
      if (match) return takeBpmsReport(request, response, operation, match.slice(1));
    }
    if (officialPath) {
      const user = userOf(request);
      const answerOfAction = await answerOfTheUsersActions({ method: method ?? 'GET', path: officialPath, query: url.searchParams, userId: user === anonymousUser ? undefined : user.id, body: () => readJsonBody(request) });
      if (answerOfAction) return answerWith(response, answerOfAction);
    }
    const userTasksOfWorkflowMatch = officialPath?.match(/^\/workflow\/([^/]+)\/usertasks$/);
    if (method === 'POST' && officialPath === '/usertask/count') return answerOfCount(request, response, userTasks);
    if (method === 'POST' && officialPath === '/workflow/count') return answerOfCount(request, response, workflows);
    if (method === 'POST' && officialPath === '/usertask') return answerOfList(request, response, 'userTasks');
    if (method === 'POST' && officialPath === '/workflow') return answerOfList(request, response, 'workflows');
    if (method === 'POST' && userTasksOfWorkflowMatch) return answerOfUserTasksOfWorkflow(request, response, userTasksOfWorkflowMatch[1]);
    if (method === 'GET' && officialPath?.startsWith('/usertask/')) return answerOfOne(response, userTasks, decodeURIComponent(officialPath.slice('/usertask/'.length)));
    if (method === 'GET' && officialPath?.startsWith('/workflow/')) return answerOfOne(response, workflows, decodeURIComponent(officialPath.slice('/workflow/'.length)));
    const oneModuleMatch = officialPath?.match(/^\/workflow-module\/([^/]+)$/);
    if (method === 'GET' && oneModuleMatch) return answerOfOneModule(response, decodeURIComponent(oneModuleMatch[1]), userOf(request));
    if (method === 'GET' && officialPath === '/workflow-module') return answerJson(response, 200, workflowModulesOfUser(userOf(request)));
    if (method === 'GET' && officialPath === '/app/current-user') return answerOfCurrentUser(request, response);
    if (method === 'GET' && path.startsWith(devShellUserPath)) return answerOfUsersCall(request, response, path);
    if (method === 'POST' && path.startsWith(devShellUserPath + '/')) return chooseUser(url, response);
    answerJson(response, 404, { error: 'the simulator does not know ' + method + ' ' + path });
  };

  const server: Server = createServer((request, response) => {
    answer(request, response).catch((error) => answerJson(response, 500, { error: String(error) }));
  });

  return {
    listen: (port, host = '127.0.0.1') =>
      new Promise((resolve) => server.listen(port, host, () => resolve((server.address() as { port: number }).port))),
    close: () =>
      new Promise((resolve) => {
        openUpdateStreams.forEach((stream) => stream.end());
        server.close(() => resolve());
        server.closeAllConnections();
      }),
    sendUpdate: (eventName, payload) => {
      for (const stream of openUpdateStreams) stream.write('event: ' + eventName + '\ndata: ' + JSON.stringify(payload) + '\n\n');
    },
  };
}
