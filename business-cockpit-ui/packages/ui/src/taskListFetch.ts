import { OfficialTasklistApi, type UserTask } from './generated/official-gui-api';
import { defaultPrimaryFilter } from './counts';
import { clientOfMyTasks } from './guiApiClients';

export const pageSize = 20;

export type TaskScreen = 'all-tasks' | 'my-tasks';

const apiOf = (screen: TaskScreen): OfficialTasklistApi =>
  screen === 'my-tasks' ? new OfficialTasklistApi({ client: clientOfMyTasks }) : new OfficialTasklistApi();

export const fetchFirstTasks = async (screen: TaskScreen): Promise<UserTask[]> => {
  const answer = await apiOf(screen).getUserTasks({
    userTasksRequest: { pageNumber: 0, pageSize, mode: defaultPrimaryFilter },
  });
  return answer.userTasks;
};
