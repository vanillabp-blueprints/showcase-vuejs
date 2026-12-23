import { OfficialCurrentUserApi, OfficialTasklistApi, OfficialWorkflowlistApi, OfficialWorkflowModulesApi } from './generated/official-gui-api/index.js';
import { client as officialClient } from './generated/official-gui-api/client.gen.js';
import { client as simulatorClient } from './generated/dev-shell-simulator-api/client.gen.js';
import { DevShellUserApi } from './generated/dev-shell-simulator-api/index.js';
import type { DevShellUser } from './generated/dev-shell-simulator-api/types.gen.js';
import type { User, UserTask, Workflow, WorkflowModule } from './generated/official-gui-api/types.gen.js';

/** The user tasks and the cases come in blocks of this size, newest first. */
export const BLOCK_SIZE = 20;

const tasklist = new OfficialTasklistApi();
const workflowlist = new OfficialWorkflowlistApi();
const userApi = new DevShellUserApi({ client: simulatorClient });
const currentUserApi = new OfficialCurrentUserApi();
const workflowModulesApi = new OfficialWorkflowModulesApi();

// A refused request throws an error which tells the status of the answer.
officialClient.interceptors.error.use((error, response) =>
  Object.assign(typeof error === 'object' && error ? error : { message: String(error ?? '') }, { status: response?.status }));

export interface BlockOf<T> {
  entries: T[];
  hasMore: boolean;
}

/** Points the client at the official GUI API of the simulator, which lives below `/official-api`. */
export function connectToSimulator(simulatorAddress: string): void {
  officialClient.setConfig({ baseUrl: `${simulatorAddress}/official-api/gui/api/v1` });
  simulatorClient.setConfig({ baseUrl: simulatorAddress });
}

export async function loadBlockOfUserTasks(pageNumber: number, workflowModuleIds?: string[]): Promise<BlockOf<UserTask>> {
  const { userTasks, page } = await tasklist.getUserTasks({ userTasksRequest: { pageNumber, pageSize: BLOCK_SIZE, sort: 'createdAt', sortAscending: false, mode: 'All', workflowModuleIds } });
  return { entries: userTasks, hasMore: page.number + 1 < page.totalPages };
}

export async function loadBlockOfWorkflows(pageNumber: number, workflowModuleIds?: string[]): Promise<BlockOf<Workflow>> {
  const { workflows, page } = await workflowlist.getWorkflows({ workflowsRequest: { pageNumber, pageSize: BLOCK_SIZE, sort: 'createdAt', sortAscending: false, mode: 'All', workflowModuleIds } });
  return { entries: workflows, hasMore: page.number + 1 < page.totalPages };
}

export const loadUserTask = (id: string): Promise<UserTask> => tasklist.getUserTask({ userTaskId: id });

export const loadWorkflow = (id: string): Promise<Workflow> => workflowlist.getWorkflow({ workflowId: id });

/** The user tasks of one case; `activeOnly` leaves out the finished ones. */
export const loadUserTasksOfWorkflow = (workflowId: string, activeOnly: boolean, limitToPermissions: boolean): Promise<UserTask[]> =>
  workflowlist.getUserTasksOfWorkflow({
    workflowId,
    llatcup: limitToPermissions,
    userTasksRequest: { mode: activeOnly ? 'OpenTasksWithFollowUp' : 'All' },
  });

/** The users the simulator offers. */
export const loadUsers = (): Promise<DevShellUser[]> => userApi.allUsers();

/** The id the simulator knows from the login cookie; `undefined` when nobody is chosen. */
export const loadChosenUserId = (): Promise<string | undefined> => userApi.getUser().catch(() => undefined);

/** Chooses a user: the simulator sets the login cookie. The id `---` signs out. */
export const chooseUser = (userId: string): Promise<unknown> => userApi.changeUser({ userId });

/** The user as the cockpit would hand it to a part, with the groups; `undefined` when nobody is chosen. */
export const loadCurrentUser = async (): Promise<User | undefined> => {
  // Without a login the simulator 1.0.0 answers 200 without a body, later releases answer 401.
  const user = await currentUserApi.currentUser().catch((error: { status?: number }) => {
    if (error.status === 401) return undefined;
    throw error;
  });
  return typeof user?.id === 'string' ? user : undefined;
};

/** The workflow modules the chosen user sees, as the cockpit lists them. */
export const loadWorkflowModules = async (): Promise<WorkflowModule[]> => (await workflowModulesApi.getWorkflowModules()).modules;
