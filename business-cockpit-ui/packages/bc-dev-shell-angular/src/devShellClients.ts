import { OfficialTasklistApi, OfficialWorkflowlistApi } from './generated/official-gui-api/index.js';
import { client as officialClient } from './generated/official-gui-api/client.gen.js';
import { client as simulatorClient } from './generated/dev-shell-simulator-api/client.gen.js';
import type { UserTask, Workflow } from './generated/official-gui-api/types.gen.js';

/** The user tasks and the cases come in blocks of this size, newest first. */
export const BLOCK_SIZE = 20;

const tasklist = new OfficialTasklistApi();
const workflowlist = new OfficialWorkflowlistApi();

export interface BlockOf<T> {
  entries: T[];
  hasMore: boolean;
}

/** Points the clients at the simulator: the official GUI API lives below `/official-api`. */
export function connectToSimulator(simulatorAddress: string): void {
  officialClient.setConfig({ baseUrl: `${simulatorAddress}/official-api/gui/api/v1` });
  simulatorClient.setConfig({ baseUrl: simulatorAddress });
}

export async function loadBlockOfUserTasks(pageNumber: number): Promise<BlockOf<UserTask>> {
  const { userTasks, page } = await tasklist.getUserTasks({ userTasksRequest: { pageNumber, pageSize: BLOCK_SIZE, sort: 'createdAt', sortAscending: false, mode: 'All' } });
  return { entries: userTasks, hasMore: page.number + 1 < page.totalPages };
}

export async function loadBlockOfWorkflows(pageNumber: number): Promise<BlockOf<Workflow>> {
  const { workflows, page } = await workflowlist.getWorkflows({ workflowsRequest: { pageNumber, pageSize: BLOCK_SIZE, sort: 'createdAt', sortAscending: false, mode: 'All' } });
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
