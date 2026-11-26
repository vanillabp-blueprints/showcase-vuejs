import { OfficialTasklistApi, type UserTask } from './generated/official-gui-api';
import { clientOfMyTasks } from './guiApiClients';
import type { PrimaryFilter } from './primaryFilters';

export const pageSize = 20;

export type TaskScreen = 'all-tasks' | 'my-tasks';

const apiOf = (screen: TaskScreen): OfficialTasklistApi =>
  screen === 'my-tasks' ? new OfficialTasklistApi({ client: clientOfMyTasks }) : new OfficialTasklistApi();

export const fetchFirstTasks = async (screen: TaskScreen, mode: PrimaryFilter): Promise<UserTask[]> => {
  const answer = await apiOf(screen).getUserTasks({
    userTasksRequest: { pageNumber: 0, pageSize, mode },
  });
  return answer.userTasks;
};
