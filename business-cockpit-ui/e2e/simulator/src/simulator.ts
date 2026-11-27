import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AppInformation } from '../../../packages/ui/src/generated/cockpit-gui-api/types.gen.ts';
import type { UserTask, WorkflowModules, Workflow } from '../../../packages/ui/src/generated/official-gui-api/types.gen.ts';

const guiApiPath = '/gui/api/v1';
const officialGuiApiPath = '/official-api/gui/api/v1';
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

export function createSimulator(): Simulator {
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

  // A module without groups is for everybody, one with groups only for a user in one of them.
  const workflowModulesOfChosenUser = (): WorkflowModules => ({
    modules: [...workflowModules.values()]
      .filter((module) => module.accessibleToGroups.length === 0 || module.accessibleToGroups.some((group) => chosenUser.groups.includes(group)))
      .map((module) => ({ id: module.id, version: 1, uri: module.uri })),
  });

  const chooseUser = (url: URL, response: ServerResponse) => {
    const id = decodeURIComponent(url.pathname.slice(devShellUserPath.length + 1));
    const groups = (url.searchParams.get('groups') ?? '').split(',').filter((group) => group !== '');
    chosenUser = { id, groups };
    answerJson(response, 200, chosenUser);
  };

  const answerOfList = async (request: IncomingMessage, response: ServerResponse, kind: 'userTasks' | 'workflows') => {
    const { entries, ...paging } = pageOf([...(kind === 'userTasks' ? userTasks : workflows).values()], (await readJsonBody(request)) as PagingRequest);
    answerJson(response, 200, { ...paging, [kind]: entries });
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
    const officialPath = path.startsWith(officialGuiApiPath + '/') ? path.slice(officialGuiApiPath.length) : undefined;
    const userTasksOfWorkflowMatch = officialPath?.match(/^\/workflow\/([^/]+)\/usertasks$/);
    if (method === 'POST' && officialPath === '/usertask') return answerOfList(request, response, 'userTasks');
    if (method === 'POST' && officialPath === '/workflow') return answerOfList(request, response, 'workflows');
    if (method === 'POST' && userTasksOfWorkflowMatch) return answerOfUserTasksOfWorkflow(request, response, userTasksOfWorkflowMatch[1]);
    if (method === 'GET' && officialPath?.startsWith('/usertask/')) return answerOfOne(response, userTasks, decodeURIComponent(officialPath.slice('/usertask/'.length)));
    if (method === 'GET' && officialPath?.startsWith('/workflow/')) return answerOfOne(response, workflows, decodeURIComponent(officialPath.slice('/workflow/'.length)));
    if (method === 'POST' && moduleIdMatch) return registerWorkflowModule(request, response, moduleIdMatch[1]);
    if (method === 'GET' && path === officialGuiApiPath + '/workflow-module') return answerJson(response, 200, workflowModulesOfChosenUser());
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
