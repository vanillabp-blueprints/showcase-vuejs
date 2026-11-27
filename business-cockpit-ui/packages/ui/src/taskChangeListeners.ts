import type { UserTaskEvent } from './generated/cockpit-gui-api';

const listeners = new Set<(taskIds: string[]) => void>();

// A list hears which tasks changed; the returned call ends the hearing.
export const whenTasksChange = (listener: (taskIds: string[]) => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const tellListeners = (taskIds: string[]): void => listeners.forEach((listener) => listener(taskIds));

export const listenersHeard = (): number => listeners.size;

const serverListeners = new Set<(events: UserTaskEvent[], stream: number) => void>();

// A page of a task and a list hear what the server reports, with who made each change, not what the tabs tell each other.
export const whenServerReportsChange = (listener: (events: UserTaskEvent[], stream: number) => void): (() => void) => {
  serverListeners.add(listener);
  return () => serverListeners.delete(listener);
};

// The number of the stream tells a list whether it has seen the first RELOAD of that stream.
export const tellServerListeners = (events: UserTaskEvent[], stream: number): void => serverListeners.forEach((listener) => listener(events, stream));
