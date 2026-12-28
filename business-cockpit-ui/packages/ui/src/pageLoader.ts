// Loads the pages a list wants and holds them. A request for a page goes into a queue, so none is lost
// when several come at once; a page that is held or on its way is never asked for twice.
export type PageLoaderParts<Row> = {
  // Milliseconds of a pause in scrolling before the pages of a far jump are asked for.
  pause: number;
  wantedPages: () => number[];
  fetchPage: (pageNumber: number) => Promise<void>;
  onChange: (held: Record<number, Row[]>) => void;
  onFailure: (failure: unknown) => void;
};

export const createPageLoader = <Row>(parts: PageLoaderParts<Row>) => {
  let held: Record<number, Row[]> = {};
  const onItsWay = new Map<number, Promise<void>>();
  const queue: number[] = [];
  let scrollPause: ReturnType<typeof setTimeout> | undefined;

  const isHeld = (number: number): boolean => number in held;
  const isOnItsWay = (number: number): boolean => onItsWay.has(number);
  const missingPages = (): number[] => parts.wantedPages().filter((number) => !isHeld(number) && !isOnItsWay(number));
  const isNextToWindow = (number: number): boolean => [number - 1, number + 1].some((next) => isHeld(next) || isOnItsWay(next));

  const hold = (next: Record<number, Row[]>) => {
    held = next;
    parts.onChange(held);
  };

  // Resolves once the page is there, also when it was on its way before.
  const load = (number: number): Promise<void> => {
    if (isHeld(number)) return Promise.resolve();
    if (!isOnItsWay(number)) {
      const request = parts.fetchPage(number).finally(() => { if (onItsWay.get(number) === request) onItsWay.delete(number); });
      onItsWay.set(number, request);
    }
    return onItsWay.get(number)!;
  };

  const drainQueue = () => {
    while (queue.length > 0) load(queue.shift()!).catch(parts.onFailure);
  };

  const loadMissing = () => {
    queue.push(...missingPages().filter((number) => !queue.includes(number)));
    drainQueue();
  };

  // The window moves on next to what is held, as with the mouse wheel: load at once. After a jump wait until the scrolling pauses.
  const scrolled = () => {
    clearTimeout(scrollPause);
    if (missingPages().every(isNextToWindow)) loadMissing();
    else scrollPause = setTimeout(loadMissing, parts.pause);
  };

  // A new look at the list drops everything of the old one.
  const reset = () => {
    clearTimeout(scrollPause);
    queue.length = 0;
    onItsWay.clear();
    hold({});
  };

  return {
    held: () => held,
    hold,
    load,
    loadMissing,
    scrolled,
    reset,
    // The clean-up step: the list calls it when it closes, and nothing is held or waiting afterwards.
    close: reset,
  };
};
