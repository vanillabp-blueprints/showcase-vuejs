import { OfficialTasklistApi, type Person, type UserTask } from './generated/official-gui-api';
import { clientOfMyTasks } from './guiApiClients';
import type { TaskScreen } from './taskListFetch';

// The most persons the search for a person to propose answers.
const mostHits = 10;

// An action goes to the same base path as the list it was taken in.
const apiOf = (screen: TaskScreen): OfficialTasklistApi =>
  screen === 'my-tasks' ? new OfficialTasklistApi({ client: clientOfMyTasks }) : new OfficialTasklistApi();

export const claim = async (screen: TaskScreen, userTaskIds: string[]): Promise<void> => {
  await apiOf(screen).claimTasks({ userTaskIds: { userTaskIds } });
};

// The claim of one row sits in the cell of the assignee and goes to the endpoint of one task.
export const claimOne = async (screen: TaskScreen, userTaskId: string, unclaim: boolean): Promise<void> => {
  await apiOf(screen).claimTask({ userTaskId, unclaim: unclaim || undefined });
};

export const propose = async (screen: TaskScreen, userTaskIds: string[], person: Person): Promise<void> => {
  await apiOf(screen).assignTasks({ userId: person.id, userTaskIds: { userTaskIds } });
};

export const removeCandidate = async (screen: TaskScreen, userTaskId: string, person: Person): Promise<void> => {
  await apiOf(screen).assignTask({ userTaskId, unassign: true, userId: person.id });
};

export const markAsRead = async (screen: TaskScreen, userTaskIds: string[], unread: boolean): Promise<void> => {
  await apiOf(screen).markTasksAsRead({ unread, userTaskIds: { userTaskIds } });
};

export const writeNote = async (screen: TaskScreen, userTaskIds: string[], text: string): Promise<void> => {
  await apiOf(screen).setUserTasksNote({ userTasksNoteRequest: { userTaskIds, text } });
};

export const writeNoteOfOne = async (screen: TaskScreen, userTaskId: string, text: string): Promise<void> => {
  await apiOf(screen).setUserTaskNote({ userTaskId, noteRequest: { text } });
};

// The task comes back at the start of its day, in the time zone of the browser; no day clears the date.
export const startOfDay = (day: string): string => new Date(`${day}T00:00:00`).toISOString();

export const setFollowUp = async (screen: TaskScreen, userTaskIds: string[], timestamp: string | undefined): Promise<void> => {
  await Promise.all(userTaskIds.map((userTaskId) =>
    apiOf(screen).setFollowUpDate({ userTaskId, followUpDateRequest: timestamp ? { timestamp } : {} })));
};

export const readTask = (screen: TaskScreen, userTaskId: string): Promise<UserTask> =>
  apiOf(screen).getUserTask({ userTaskId });

export const findPersons = async (query: string): Promise<Person[]> => {
  const answer = await new OfficialTasklistApi().findUsers({ query, limit: mostHits });
  return answer.users ?? [];
};

// Opening a task reads it and marks it as read in one call.
export const openTaskOf = (screen: TaskScreen, userTaskId: string): Promise<UserTask> =>
  apiOf(screen).getUserTask({ userTaskId, markAsRead: true });

export const markOneAsRead = async (screen: TaskScreen, userTaskId: string, unread: boolean): Promise<void> => {
  await apiOf(screen).markTaskAsRead({ userTaskId, unread: unread || undefined });
};
