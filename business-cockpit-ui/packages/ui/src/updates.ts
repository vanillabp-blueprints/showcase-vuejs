import { tellServerListeners } from './taskChangeListeners';
import { tellCaseListeners } from './openCaseChanges';
import { UpdatesApi, type UserTaskUpdate, type WorkflowUpdate } from './generated/cockpit-gui-api';

// The update stream tells which kind of entity changed, with the name of the event. It is opened once per tab.
// The generated client stops when the server ends the stream in order, so a new one is opened here.
export const listenToUpdates = async (onUpdateOfKind: (kind: string) => void): Promise<void> => {
  while (true) {
    await listenToOneStream(onUpdateOfKind);
    await new Promise((later) => setTimeout(later, pauseBeforeConnectingAgain));
  }
};

const pauseBeforeConnectingAgain = 100;

const listenToOneStream = async (onUpdateOfKind: (kind: string) => void): Promise<void> => {
  const updates = await new UpdatesApi().getUpdates({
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
};
