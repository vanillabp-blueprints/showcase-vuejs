const listeners = new Set<(taskIds: string[]) => void>();

// A list hears which tasks changed; the returned call ends the hearing.
export const whenTasksChange = (listener: (taskIds: string[]) => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const tellListeners = (taskIds: string[]): void => listeners.forEach((listener) => listener(taskIds));

export const listenersHeard = (): number => listeners.size;

const serverListeners = new Set<(taskIds: string[]) => void>();

// The page of a task hears only what the server reports, not what the tabs tell each other.
export const whenServerReportsChange = (listener: (taskIds: string[]) => void): (() => void) => {
  serverListeners.add(listener);
  return () => serverListeners.delete(listener);
};

export const tellServerListeners = (taskIds: string[]): void => serverListeners.forEach((listener) => listener(taskIds));
