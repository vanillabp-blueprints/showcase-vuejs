import type { User, UserTask } from './generated/official-gui-api';
import { screens } from './screens';

// The tabs of the cockpit talk on this channel.
export const channelName = 'bc-cockpit';
// A task tab finds its list by this name when it has no other way.
const listWindowName = 'bc-list';
const listPaths = screens.filter(({ isList }) => isList).flatMap(({ paths }) => Object.values(paths));

// How long the task tab waits for a list to answer before it shows the list itself.
const answerWaitMs = 300;
// How long the task tab waits for the browser to close it before it says where the list is.
const closeWaitMs = 300;

export const isListPath = (path: string): boolean => listPaths.includes(path);

// The click on the title of a task: the list names its window right before the task tab exists, and keeps its tab.
// The window is opened without `noopener`, so the task tab has the list as its `window.opener`.
export const openTaskInTab = (event: Event, taskUrl: string): void => {
  event.preventDefault();
  window.name = listWindowName;
  window.open(taskUrl);
};

// Only the assignee of a task that is still going could lose input, so only for such a task the cockpit asks and warns.
export const mayLoseInput = (task: UserTask | undefined, user: User | undefined): boolean =>
  !!task?.assignee && task.assignee.id === user?.id && !task.endedAt;

const warnOnLeave = (event: BeforeUnloadEvent): void => event.preventDefault();

export const warnWhenLeaving = (): void => window.addEventListener('beforeunload', warnOnLeave);
export const stopWarningWhenLeaving = (): void => window.removeEventListener('beforeunload', warnOnLeave);

const listByReference = (): Window | undefined => {
  try {
    const list = window.opener as Window | null;
    return list && !list.closed && list.location.origin === location.origin && isListPath(list.location.pathname) ? list : undefined;
  } catch {
    // Another origin: not usable.
    return undefined;
  }
};

const aListAnswers = (): Promise<boolean> => new Promise((resolve) => {
  const channel = new BroadcastChannel(channelName);
  const id = crypto.randomUUID();
  const finish = (answered: boolean) => { clearTimeout(timer); channel.close(); resolve(answered); };
  const timer = setTimeout(() => finish(false), answerWaitMs);
  channel.onmessage = ({ data }) => { if (data?.type === 'list-pong' && data.id === id) finish(true); };
  channel.postMessage({ type: 'list-ping', id });
});

export type Outcome = 'listInFront' | 'showListHere';

// Runs inside the click of the button, or of the confirm button of the dialog, so the browser allows the list to come to the front.
// Before the call which brings the list to the front it waits for nothing but the first answer of a list.
export const backToTheList = async (onTabStays: () => void): Promise<Outcome> => {
  stopWarningWhenLeaving();
  const list = listByReference();
  if (list) {
    list.focus();
  } else if (await aListAnswers()) {
    window.open('', listWindowName);
  } else {
    return 'showListHere';
  }
  window.close();
  setTimeout(() => { if (!window.closed) onTabStays(); }, closeWaitMs);
  return 'listInFront';
};
