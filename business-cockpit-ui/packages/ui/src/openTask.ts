import { ref } from 'vue';
import type { UserTask } from './generated/official-gui-api';
import { tellListeners } from './taskChangeListeners';

// The task the page shows; the actions in the application header work on it.
export const openTask = ref<UserTask>();

// The tabs of the cockpit talk on this channel; a task tab names the task it changed.
const channelName = 'bc-cockpit';
const changedMessage = 'task-changed';

type Announcement = { kind: typeof changedMessage; taskId: string };

const isAnnouncement = (data: unknown): data is Announcement =>
  (data as Announcement | undefined)?.kind === changedMessage && typeof (data as Announcement).taskId === 'string';

// A list in another tab reads the row of the task again at once, without waiting for the update stream.
export const announceChangeOf = (taskId: string): void => {
  const channel = new BroadcastChannel(channelName);
  channel.postMessage({ kind: changedMessage, taskId } satisfies Announcement);
  channel.close();
};

export const listenToOtherTabs = (): (() => void) => {
  const channel = new BroadcastChannel(channelName);
  channel.onmessage = ({ data }) => {
    if (isAnnouncement(data)) tellListeners([data.taskId]);
  };
  return () => channel.close();
};
