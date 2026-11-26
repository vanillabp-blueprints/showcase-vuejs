import { OfficialTasklistApi, type SearchQuery, type UserTask } from './generated/official-gui-api';
import { clientOfMyTasks } from './guiApiClients';
import type { PrimaryFilter } from './primaryFilters';
import { sortParametersOf, type Sort } from './taskSort';

export const pageSize = 20;

export type TaskScreen = 'all-tasks' | 'my-tasks';

const apiOf = (screen: TaskScreen): OfficialTasklistApi =>
  screen === 'my-tasks' ? new OfficialTasklistApi({ client: clientOfMyTasks }) : new OfficialTasklistApi();

export const fetchFirstTasks = async (screen: TaskScreen, mode: PrimaryFilter, searchQueries: SearchQuery[] = [], sort: Sort = undefined): Promise<UserTask[]> => {
  const answer = await apiOf(screen).getUserTasks({
    userTasksRequest: { pageNumber: 0, pageSize, mode, ...(searchQueries.length > 0 && { searchQueries }), ...sortParametersOf(sort) },
  });
  return answer.userTasks;
};

export const maxSuggestions = 20;

// Words of the reported data that contain the input; the server answers one more than shown, the most frequent first.
export const fetchSuggestions = async (screen: TaskScreen, query: string, searchQueries: SearchQuery[]): Promise<string[]> => {
  const answer = await apiOf(screen).getUserTaskKwicResults({ query, kwicRequest: { searchQueries } });
  return answer.result.slice(0, maxSuggestions).map((word) => word.item);
};
