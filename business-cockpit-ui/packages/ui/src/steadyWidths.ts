import { computed, nextTick, shallowRef } from 'vue';

const keyOf = (cell: HTMLElement): string => cell.dataset.column ?? cell.dataset.moduleColumn ?? cell.dataset.failedModule ?? '';

// The browser sizes the columns of a table by the rows which are drawn. While the user scrolls these are other rows all the
// time, and empty ones after a jump, so the columns would move. This keeps the widths the columns have, and lets them grow
// only when the list settles. `chosenWidthOf` is the width the user gave a column; it always counts.
export const createSteadyWidths = (header: () => HTMLElement[], chosenWidthOf: (key: string) => number | undefined) => {
  const kept = shallowRef(new Map<string, number>());
  const isKept = shallowRef(false);

  const styleOf = (key: string): Record<string, string> => {
    const width = kept.value.get(key);
    if (width === undefined || chosenWidthOf(key) !== undefined) return {};
    return isKept.value ? { width: `${width}px`, minWidth: `${width}px`, maxWidth: `${width}px` } : { minWidth: `${width}px` };
  };
  const tableWidth = computed(() => (isKept.value
    ? `${[...kept.value].reduce((sum, [key, width]) => sum + (chosenWidthOf(key) ?? width), 0)}px`
    : undefined));

  // Lets the browser size the columns once more, none smaller than before unless the columns are others, and keeps the result.
  const settle = async (change: () => void) => {
    const before = header().map(keyOf).join();
    isKept.value = false;
    change();
    await nextTick();
    if (header().map(keyOf).join() !== before) {
      kept.value = new Map();
      await nextTick();
    }
    kept.value = new Map(header().map((cell) => [keyOf(cell), cell.getBoundingClientRect().width]));
    isKept.value = kept.value.size > 0;
    await nextTick();
  };
  // The window of the browser has another size, so the widths kept for the old one are of no use.
  const forget = () => { kept.value = new Map(); isKept.value = false; };

  return { styleOf, tableWidth, isKept, settle, forget };
};
