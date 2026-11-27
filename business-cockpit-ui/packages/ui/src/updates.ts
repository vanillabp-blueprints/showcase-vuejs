import { tellServerListeners } from './taskChangeListeners';
import { tellCaseListeners } from './openCaseChanges';
import { goToTheLogin } from './login';
import { UpdatesApi, type UserTaskUpdate, type WorkflowUpdate } from './generated/cockpit-gui-api';

// The update stream tells which kind of entity changed, with the name of the event. It is opened once per tab.
// The generated client stops when the server ends the stream in order, so a new one is opened here, right away.
// A lost connection is tried again with a growing pause; a refused login ends the trying and asks for the login.
export const listenToUpdates = async (onUpdateOfKind: (kind: string) => void): Promise<void> => {
  let lostInARow = 0;
  while (true) {
    const ended = await listenToOneStream(onUpdateOfKind);
    if (ended === 'unauthorized') return goToTheLogin();
    lostInARow = ended === 'lost' ? lostInARow + 1 : 0;
    await new Promise((later) => setTimeout(later, pauseBeforeConnectingAgain(lostInARow)));
  }
};

const unauthorized = 401;
const shortestPause = 1000;
const longestPause = 15000;
const pauseAfterAnEnd = 100;

const pauseBeforeConnectingAgain = (lostInARow: number): number =>
  lostInARow === 0 ? pauseAfterAnEnd : Math.min(shortestPause * 2 ** (lostInARow - 1), longestPause);

// The generated client would retry by itself without end; it is told to stop after the first failure.
const listenToOneStream = async (onUpdateOfKind: (kind: string) => void): Promise<'in-order' | 'lost' | 'unauthorized'> => {
  let answeredWith: number | undefined;
  let lost = false;
  const updates = await new UpdatesApi().getUpdates({
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await fetch(input, init);
      answeredWith = response.status;
      return response;
    },
    sseMaxRetryAttempts: 1,
    onSseError: () => { lost = true; },
    onSseEvent: ({ event, data }) => {
      if (!event || event === 'ping') return;
      if (event === 'UserTask') tellServerListeners((data as unknown as UserTaskUpdate[]).map(({ event }) => event));
      if (event === 'Workflow') tellCaseListeners((data as unknown as WorkflowUpdate[]).map(({ event }) => event));
      onUpdateOfKind(event);
    },
  });
  for await (const _delivery of updates.stream) {
    // Everything is handled in onSseEvent, one call per delivery.
  }
  if (answeredWith === unauthorized) return 'unauthorized';
  return lost ? 'lost' : 'in-order';
};
