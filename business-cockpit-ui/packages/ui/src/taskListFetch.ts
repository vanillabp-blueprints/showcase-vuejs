import { OfficialTasklistApi, OfficialWorkflowlistApi, type SearchQuery, type UserTask, type UserTaskRetrieveMode, type WorkflowRetrieveMode } from './generated/official-gui-api';
import { clientOfMyTasks } from './guiApiClients';
import { isCaseScreen, type ListScreen, type PrimaryFilter } from './primaryFilters';
import { sortParametersOf, type Sort } from './taskSort';

export const pageSize = 20;

export type TaskScreen = 'all-tasks' | 'my-tasks';

const apiOf = (screen: TaskScreen): OfficialTasklistApi =>
  screen === 'my-tasks' ? new OfficialTasklistApi({ client: clientOfMyTasks }) : new OfficialTasklistApi();

// One page of rows of the list, whatever the kind of its rows.
// A case has the fields of a row which its columns show: id, business id, title, note, created, ended, state and module.
// The fields only a task has are never drawn in the case list, so the list holds both kinds as rows of one type.
export type PageOfRows = { rows: UserTask[]; totalElements: number; serverTimestamp: string };

// The first page of a look at the list is asked without a timestamp; the answer names the one every later page sends.
export const fetchRowsPage = async (
  screen: ListScreen,
  mode: PrimaryFilter,
  searchQueries: SearchQuery[],
  sort: Sort,
  pageNumber: number,
  initialTimestamp: string | undefined,
): Promise<PageOfRows> => {
  const request = { pageNumber, pageSize, ...(searchQueries.length > 0 && { searchQueries }), ...sortParametersOf(sort) };
  if (isCaseScreen(screen)) {
    const answer = await new OfficialWorkflowlistApi().getWorkflows({
      initialTimestamp,
      workflowsRequest: { ...request, mode: mode as WorkflowRetrieveMode },
    });
    return { rows: answer.workflows as unknown as UserTask[], totalElements: answer.page.totalElements, serverTimestamp: answer.serverTimestamp };
  }
  const answer = await apiOf(screen as TaskScreen).getUserTasks({
    initialTimestamp,
    userTasksRequest: { ...request, mode: mode as UserTaskRetrieveMode },
  });
  return { rows: answer.userTasks, totalElements: answer.page.totalElements, serverTimestamp: answer.serverTimestamp };
};

// The rows of a page of the list when rows above it which the server no longer returns still take their place:
// the page starts that many rows before the page of the server of the same number.
export const fetchRowsPageShifted = async (
  screen: ListScreen,
  mode: PrimaryFilter,
  searchQueries: SearchQuery[],
  sort: Sort,
  pageNumber: number,
  initialTimestamp: string | undefined,
  shift: number,
  count = pageSize,
): Promise<PageOfRows> => {
  const start = pageNumber * pageSize - shift;
  const firstPage = Math.floor(start / pageSize);
  const offset = start - firstPage * pageSize;
  const fetchPage = (number: number) => fetchRowsPage(screen, mode, searchQueries, sort, number, initialTimestamp);
  if (offset === 0 && count === pageSize) return fetchPage(firstPage);
  const [above, below] = await Promise.all([fetchPage(firstPage), fetchPage(firstPage + 1)]);
  return { ...above, rows: [...above.rows, ...below.rows].slice(offset, offset + count) };
};

export const maxSuggestions = 20;

// Words of the reported data that contain the input; the server answers one more than shown, the most frequent first.
export const fetchSuggestions = async (screen: ListScreen, query: string, searchQueries: SearchQuery[]): Promise<string[]> => {
  const answer = isCaseScreen(screen)
    ? await new OfficialWorkflowlistApi().getKwicResults({ query, kwicRequest: { searchQueries } })
    : await apiOf(screen as TaskScreen).getUserTaskKwicResults({ query, kwicRequest: { searchQueries } });
  return answer.result.slice(0, maxSuggestions).map((word) => word.item);
};
