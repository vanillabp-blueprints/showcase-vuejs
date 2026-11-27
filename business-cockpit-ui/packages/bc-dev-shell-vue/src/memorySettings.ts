/**
 * The settings service of the dev shell. The simulator has no settings, so the settings live in
 * memory only and are gone with the page.
 */
export const createMemorySettings = () => {
  const values = new Map<string, unknown>();
  return {
    get: async (key: string): Promise<unknown> => values.get(key),
    set: (key: string, value: unknown): void => void values.set(key, value),
    setWhileChanging: (key: string, value: unknown): void => void values.set(key, value),
  };
};

export type MemorySettings = ReturnType<typeof createMemorySettings>;
