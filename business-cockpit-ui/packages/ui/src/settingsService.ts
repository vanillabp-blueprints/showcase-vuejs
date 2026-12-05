export type SettingsEndpoints = {
  read: (key: string) => Promise<unknown>;
  write: (key: string, value: unknown) => Promise<void>;
};

const prefix = 'bc';
const separator = ':';
const defaultQuietMilliseconds = 500;

// The server refuses a key with a dot, so the dots of a path become the separator as well.
export const settingKeyOf = (...parts: string[]): string =>
  [prefix, ...parts].join(separator).replaceAll('.', separator);

const refuseKeyWithDot = (key: string): void => {
  if (key.includes('.')) throw new Error(`The key of a setting has no '.', use '${separator}': ${key}`);
};

export const createSettingsService = (
  endpoints: SettingsEndpoints,
  quietMilliseconds = defaultQuietMilliseconds,
) => {
  const cache = new Map<string, Promise<unknown>>();
  const waitingWrites = new Map<string, ReturnType<typeof setTimeout>>();

  // The value stays in the cache for this visit; a write the server refused is a warning, not an uncaught error.
  const write = (key: string, value: unknown): void => {
    endpoints.write(key, value).catch((failure: unknown) => console.warn(`The setting ${key} was not saved:`, failure));
  };

  const get = async (key: string): Promise<unknown> => {
    refuseKeyWithDot(key);
    if (!cache.has(key)) cache.set(key, endpoints.read(key));
    return cache.get(key);
  };

  const set = (key: string, value: unknown): void => {
    refuseKeyWithDot(key);
    cache.set(key, Promise.resolve(value));
    write(key, value);
  };

  // A change which comes often, like a column width while dragging, is written when it has stopped.
  const setWhileChanging = (key: string, value: unknown): void => {
    refuseKeyWithDot(key);
    cache.set(key, Promise.resolve(value));
    clearTimeout(waitingWrites.get(key));
    waitingWrites.set(key, setTimeout(() => {
      waitingWrites.delete(key);
      write(key, value);
    }, quietMilliseconds));
  };

  return { get, set, setWhileChanging };
};
