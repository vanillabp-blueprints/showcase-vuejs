import { UpdatesApi } from './generated/cockpit-gui-api';

// The update stream tells which kind of entity changed, with the name of the event. It is
// opened once per tab. The generated client connects again by itself when the stream ends.
export const listenToUpdates = async (onUpdateOfKind: (kind: string) => void): Promise<void> => {
  const updates = await new UpdatesApi().getUpdates({
    onSseEvent: ({ event }) => {
      if (event && event !== 'ping') onUpdateOfKind(event);
    },
  });
  for await (const _delivery of updates.stream) {
    // Everything is handled in onSseEvent, one call per delivery.
  }
};
