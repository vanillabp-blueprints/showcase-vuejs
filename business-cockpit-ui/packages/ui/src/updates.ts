import { UpdatesApi, type UserTaskUpdate } from './generated/cockpit-gui-api';

// The update stream tells which kind of entity changed, with the name of the event. It is
// opened once per tab. The generated client connects again by itself when the stream ends.
export const listenToUpdates = async (onUpdateOfKind: (kind: string) => void): Promise<void> => {
  const updates = await new UpdatesApi().getUpdates({
    onSseEvent: ({ event, data }) => {
      if (!event || event === 'ping') return;
      if (event === 'UserTask') tellTheLists(data as unknown as UserTaskUpdate[]);
      onUpdateOfKind(event);
    },
  });
  for await (const _delivery of updates.stream) {
    // Everything is handled in onSseEvent, one call per delivery.
  }
};

const taskListeners = new Set<(taskIds: string[]) => void>();

const tellTheLists = (updates: UserTaskUpdate[]) => {
  const changed = updates.filter(({ event }) => event.type === 'UPDATE').map(({ event }) => event.id);
  if (changed.length > 0) taskListeners.forEach((listener) => listener(changed));
};

// A list hears which tasks changed; the returned call ends the hearing.
export const whenTasksChange = (listener: (taskIds: string[]) => void): (() => void) => {
  taskListeners.add(listener);
  return () => taskListeners.delete(listener);
};
