const listeners = new Set<(taskIds: string[]) => void>();

// A list hears which tasks changed; the returned call ends the hearing.
export const whenTasksChange = (listener: (taskIds: string[]) => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const tellListeners = (taskIds: string[]): void => listeners.forEach((listener) => listener(taskIds));

export const listenersHeard = (): number => listeners.size;
