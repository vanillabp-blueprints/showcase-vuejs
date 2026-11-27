import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import type { AppInformation } from '../../../packages/ui/src/generated/cockpit-gui-api/types.gen.ts';
import type { UserTask, WorkflowModules, Workflow } from '../../../packages/ui/src/generated/official-gui-api/types.gen.ts';

const guiApiPath = '/gui/api/v1';
const officialGuiApiPath = '/official-api/gui/api/v1';
const contentTypes: Record<string, string> = { '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.txt': 'text/plain' };
const bpmsApiPath = '/bpms/api/v1_1';
const devShellUserPath = '/dev-shell/user';
const updateStreamPingMilliseconds = 15_000;

interface RegisteredWorkflowModule {
  id: string;
  uri: string;
  accessibleToGroups: string[];
}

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

export const defaultUsers: PretendUser[] = [
  { id: 'john', email: 'john@example.com', firstName: 'John', lastName: 'Doe', groups: ['ADMIN', 'RISK_ASSESSMENT'] },
  { id: 'jane', email: 'jane@example.com', firstName: 'Jane', lastName: 'Doe', groups: ['RISK_ASSESSMENT'] },
  { id: 'joe', email: 'joe@example.com', firstName: 'Joe', lastName: 'Doe', groups: ['ADMIN'] },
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

const appInformation: AppInformation = {
  titleShort: 'acme',
  titleLong: 'Business Cockpit of acme',
  version: 'simulator',
};

const anonymousUser: ChosenUser = { id: 'anonymous', groups: [] };

export interface Simulator {
  listen(port: number, host?: string): Promise<number>;
  close(): Promise<void>;
  /** Sends an event to every open update stream, the way the cockpit does when data changes. */
  sendUpdate(eventName: string, payload: unknown): void;
  /** Adds a user task as if a workflow module had reported it; the official GUI API lists it from then on. */
  reportUserTask(userTask: UserTask): void;
  /** Adds a case as if a workflow module had reported it. */
  reportWorkflow(workflow: Workflow): void;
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
  let chosenUser = anonymousUser;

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

  const registerWorkflowModule = async (request: IncomingMessage, response: ServerResponse, id: string) => {
    const body = await readJsonBody(request);
    const accessibleToGroups = Array.isArray(body.accessibleToGroups) ? (body.accessibleToGroups as string[]) : [];
    workflowModules.set(id, { id, uri: String(body.uri ?? ''), accessibleToGroups });
    answerJson(response, 200, {});
  };

  const personOf = (id: string) => ({ id, display: id });

  // The event a workflow module sends when it creates a user task; the cockpit keeps it as a user task of the lists.
  const takeUserTaskCreated = async (request: IncomingMessage, response: ServerResponse) => {
    const event = await readJsonBody(request);
    // The real BPMS API names the user task by `userTaskId`; `id` is the id of the event, and a report needs both and a title.
    const missing = ['userTaskId', 'id', 'title'].find((name) => event[name] === undefined || event[name] === null);
    if (missing) return answerJson(response, 400, { error: `The request is not valid: '${missing}' is missing.` });
    const id = String(event.userTaskId);
    const timestamp = String(event.timestamp ?? new Date().toISOString());
    const workflowModuleId = String(event.workflowModuleId);
    const strings = (value: unknown): string[] => (Array.isArray(value) ? (value as string[]) : []);
    userTasks.set(id, {
      id,
      createdAt: timestamp,
      updatedAt: timestamp,
      workflowModuleId,
      workflowModuleUri: workflowModules.get(workflowModuleId)?.uri ?? '',
      bpmnProcessId: String(event.bpmnProcessId),
      workflowId: event.workflowId as string | undefined,
      title: event.title as Record<string, string>,
      taskDefinition: String(event.taskDefinition),
      uiUri: String(event.uiUriPath ?? ''),
      uiUriType: event.uiUriType as UserTask['uiUriType'],
      assignee: event.assignee ? personOf(String(event.assignee)) : undefined,
      candidateUsers: strings(event.candidateUsers).map(personOf),
      candidateGroups: strings(event.candidateGroups).map((group) => ({ id: group })),
    } as UserTask);
    answerJson(response, 200, {});
  };

  const claim = (response: ServerResponse, userTaskId: string, user: ChosenUser) => {
    const userTask = userTasks.get(userTaskId);
    if (!userTask) return answerJson(response, 404, { error: 'unknown id ' + userTaskId });
    userTasks.set(userTaskId, { ...userTask, assignee: personOf(user.id) });
    answerJson(response, 200, {});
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

  // A module without groups is for everybody, one with groups only for a user in one of them.
  const workflowModulesOfUser = (user: ChosenUser): WorkflowModules => ({
    modules: [...workflowModules.values()]
      .filter((module) => module.accessibleToGroups.length === 0 || module.accessibleToGroups.some((group) => user.groups.includes(group)))
      .map((module) => ({ id: module.id, version: 1, uri: module.uri })),
  });

  // A module a user may not see is unknown to that user, as in the real cockpit.
  const answerOfOneModule = (response: ServerResponse, id: string, user: ChosenUser) => {
    const module = workflowModulesOfUser(user).modules.find((visible) => visible.id === id);
    if (module) answerJson(response, 200, module);
    else answerJson(response, 404, { error: 'unknown module ' + id });
  };

  // The user is the one of the login cookie; a request without it gets the user chosen with the groups in the address.
  const userOf = (request: IncomingMessage): ChosenUser => {
    const token = cookieValueOf(request, loginCookieName);
    return (token && userOfToken(token)) || chosenUser;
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
    // An id the simulator does not know is a user of the test itself, with the groups it names.
    if (!url.searchParams.has('groups')) return answerJson(response, 404, { error: 'unknown user ' + id });
    chosenUser = { id, groups: url.searchParams.get('groups')!.split(',').filter((group) => group !== '') };
    signIn(response, chosenUser);
  };

  const answerOfUserDetails = (response: ServerResponse, user: ChosenUser) => {
    const known = users.find((one) => one.id === user.id);
    if (known) return answerJson(response, 200, detailsOf(known));
    answerJson(response, user === anonymousUser ? 404 : 200, user === anonymousUser ? { error: 'nobody is signed in' } : user);
  };

  const answerOfCurrentUser = (request: IncomingMessage, response: ServerResponse) => {
    const user = userOf(request);
    if (user === anonymousUser) return response.writeHead(200).end();
    const known = users.find((one) => one.id === user.id);
    answerJson(response, 200, {
      id: user.id,
      display: known ? `${known.firstName} ${known.lastName}` : user.id,
      email: known?.email,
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
    const moduleIdMatch = path.match(new RegExp('^' + bpmsApiPath + '/workflow-module/([^/]+)$'));

    if (method === 'GET' && path === guiApiPath + '/app/info') return answerJson(response, 200, appInformation);
    if (method === 'GET' && path === guiApiPath + '/updates') return openUpdateStream(response);
    // The cockpit user interface asks the official calls at the path of the cockpit, the dev shells below the prefix of the official API.
    const officialPrefix = [officialGuiApiPath, guiApiPath + '/current-user', guiApiPath].find((prefix) => path.startsWith(prefix + '/'));
    const officialPath = officialPrefix ? path.slice(officialPrefix.length) : undefined;
    const claimMatch = officialPath?.match(/^\/usertask\/([^/]+)\/claim$/);
    if (method === 'GET' && modulesFolder && path.startsWith('/wm/')) return serveModuleFile(request, response, path);
    if (method === 'POST' && path === bpmsApiPath + '/usertask/created') return takeUserTaskCreated(request, response);
    if (method === 'PATCH' && claimMatch) return claim(response, decodeURIComponent(claimMatch[1]), userOf(request));
    const userTasksOfWorkflowMatch = officialPath?.match(/^\/workflow\/([^/]+)\/usertasks$/);
    if (method === 'POST' && officialPath === '/usertask/count') return answerOfCount(request, response, userTasks);
    if (method === 'POST' && officialPath === '/workflow/count') return answerOfCount(request, response, workflows);
    if (method === 'POST' && officialPath === '/usertask') return answerOfList(request, response, 'userTasks');
    if (method === 'POST' && officialPath === '/workflow') return answerOfList(request, response, 'workflows');
    if (method === 'POST' && userTasksOfWorkflowMatch) return answerOfUserTasksOfWorkflow(request, response, userTasksOfWorkflowMatch[1]);
    if (method === 'GET' && officialPath?.startsWith('/usertask/')) return answerOfOne(response, userTasks, decodeURIComponent(officialPath.slice('/usertask/'.length)));
    if (method === 'GET' && officialPath?.startsWith('/workflow/')) return answerOfOne(response, workflows, decodeURIComponent(officialPath.slice('/workflow/'.length)));
    if (method === 'POST' && moduleIdMatch) return registerWorkflowModule(request, response, moduleIdMatch[1]);
    const oneModuleMatch = officialPath?.match(/^\/workflow-module\/([^/]+)$/);
    if (method === 'GET' && oneModuleMatch) return answerOfOneModule(response, decodeURIComponent(oneModuleMatch[1]), userOf(request));
    if (method === 'GET' && officialPath === '/workflow-module') return answerJson(response, 200, workflowModulesOfUser(userOf(request)));
    if (method === 'GET' && officialPath === '/app/current-user') return answerOfCurrentUser(request, response);
    if (method === 'GET' && path.startsWith(devShellUserPath)) return answerOfUsersCall(request, response, path);
    if ((method === 'PUT' || method === 'POST') && path.startsWith(devShellUserPath + '/')) return chooseUser(url, response);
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
    reportUserTask: (userTask) => void userTasks.set(userTask.id, userTask),
    reportWorkflow: (workflow) => void workflows.set(workflow.id, workflow),
    sendUpdate: (eventName, payload) => {
      for (const stream of openUpdateStreams) stream.write('event: ' + eventName + '\ndata: ' + JSON.stringify(payload) + '\n\n');
    },
  };
}
