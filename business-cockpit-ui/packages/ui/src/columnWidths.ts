import { reactive } from 'vue';
import { settings } from './settings';
import { settingKeyOf } from './settingsService';

export type WidthStyle = { width?: string; minWidth?: string; maxWidth?: string };

const smallestWidth = 40;
const widestWithoutChoice = '20rem';

// The width a user gave a column is kept per list and path. The key has no dot, so the dots of the path become colons.
export const widthSettingKeyOf = (screen: string, path: string): string => settingKeyOf('columns', screen, 'width', path);

const isWidth = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= smallestWidth;

// What a column is allowed in width: the one the user chose, else the one the module asked for, else no more than a fixed room.
export const widthStyleOf = (chosen: number | undefined, declared?: string): WidthStyle => {
  if (chosen !== undefined) return { width: `${chosen}px`, minWidth: `${chosen}px`, maxWidth: `${chosen}px` };
  if (declared) return { width: declared, maxWidth: declared };
  return { maxWidth: widestWithoutChoice };
};

export const createColumnWidths = (screenNow: () => string) => {
  const chosen = reactive<Record<string, number>>({});
  const asked = new Set<string>();

  // A width is read once per list and path, the first time the column is drawn.
  const read = (path: string) => {
    const key = widthSettingKeyOf(screenNow(), path);
    if (asked.has(key)) return;
    asked.add(key);
    settings.get(key).then((value) => { if (isWidth(value) && chosen[key] === undefined) chosen[key] = value; }).catch(() => undefined);
  };

  const widthOf = (path: string): number | undefined => {
    read(path);
    return chosen[widthSettingKeyOf(screenNow(), path)];
  };

  const choose = (path: string, width: number) => {
    const key = widthSettingKeyOf(screenNow(), path);
    const rounded = Math.round(Math.max(width, smallestWidth));
    chosen[key] = rounded;
    settings.setWhileChanging(key, rounded);
  };

  // The right edge of a header follows the pointer from the width the header has when the drag starts.
  const startDrag = (path: string, header: HTMLElement, event: PointerEvent) => {
    const startX = event.clientX;
    const startWidth = header.getBoundingClientRect().width;
    const move = (later: PointerEvent) => choose(path, startWidth + later.clientX - startX);
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };

  return { widthOf, startDrag };
};
