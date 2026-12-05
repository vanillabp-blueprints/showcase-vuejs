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
    await pauseBeforeConnectingAgain(lostInARow);
  }
};

// The number of the stream which is open now; none while the stream is connecting or waits for its next attempt.
let streamNumber = 0;
let isOpen = false;
export const openStreamNumber = (): number | undefined => (isOpen ? streamNumber : undefined);

// Every ordinary request ends the pause of a stream which waits for its next attempt, so it connects at once.
let endPause: (() => void) | undefined;
export const connectNowWhenWaiting = (): void => endPause?.();

const pauseBeforeConnectingAgain = (lostInARow: number): Promise<void> =>
  new Promise((connect) => {
    const timer = setTimeout(() => { endPause = undefined; connect(); }, pauseAfter(lostInARow));
    endPause = () => { clearTimeout(timer); endPause = undefined; connect(); };
  });

const unauthorized = 401;
const shortestPause = 1000;
const longestPause = 15000;
const pauseAfterAnEnd = 100;

const pauseAfter = (lostInARow: number): number =>
  lostInARow === 0 ? pauseAfterAnEnd : Math.min(shortestPause * 2 ** (lostInARow - 1), longestPause);

// The generated client would retry by itself without end; it is told to stop after the first failure.
const listenToOneStream = async (onUpdateOfKind: (kind: string) => void): Promise<'in-order' | 'lost' | 'unauthorized'> => {
  let answeredWith: number | undefined;
  let lost = false;
  const updates = await new UpdatesApi().getUpdates({
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await fetch(input, init);
      answeredWith = response.status;
      streamNumber += 1;
      isOpen = response.ok;
      return response;
    },
    sseMaxRetryAttempts: 1,
    onSseError: () => { lost = true; },
    onSseEvent: ({ event, data }) => {
      if (!event || event === 'ping') return;
      if (event === 'UserTask') tellServerListeners((data as unknown as UserTaskUpdate[]).map(({ event }) => event), streamNumber);
      if (event === 'Workflow') tellCaseListeners((data as unknown as WorkflowUpdate[]).map(({ event }) => event), streamNumber);
      onUpdateOfKind(event);
    },
  });
  for await (const _delivery of updates.stream) {
    // Everything is handled in onSseEvent, one call per delivery.
  }
  isOpen = false;
  if (answeredWith === unauthorized) return 'unauthorized';
  return lost ? 'lost' : 'in-order';
};
