import { ref } from 'vue';
import type { UserTask } from './generated/official-gui-api';
import { tellListeners } from './taskChangeListeners';
import { channelName, isListPath } from './taskTab';

// The task the page shows; the actions in the application header work on it.
export const openTask = ref<UserTask>();

// A task tab names the task it changed on the channel of the tabs.
const changedMessage = 'task-changed';

type Announcement = { kind: typeof changedMessage; taskId: string };
type Ping = { type: 'list-ping'; id: string };

const isAnnouncement = (data: unknown): data is Announcement =>
  (data as Announcement | undefined)?.kind === changedMessage && typeof (data as Announcement).taskId === 'string';

// A list in another tab reads the row of the task again at once, without waiting for the update stream.
export const announceChangeOf = (taskId: string): void => {
  const channel = new BroadcastChannel(channelName);
  channel.postMessage({ kind: changedMessage, taskId } satisfies Announcement);
  channel.close();
};

const isPing = (data: unknown): data is Ping => (data as Ping | undefined)?.type === 'list-ping' && typeof (data as Ping).id === 'string';

export const listenToOtherTabs = (): (() => void) => {
  const channel = new BroadcastChannel(channelName);
  channel.onmessage = ({ data }) => {
    if (isAnnouncement(data)) tellListeners([data.taskId]);
    // Only a list page answers, and it says whether the user sees it.
    if (isPing(data) && isListPath(location.pathname)) {
      channel.postMessage({ type: 'list-pong', id: data.id, visible: document.visibilityState === 'visible' });
    }
  };
  return () => channel.close();
};
