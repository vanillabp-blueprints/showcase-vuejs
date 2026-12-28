import { readonly, ref, shallowRef } from 'vue';
import { columnsOfWindow, type ModuleColumn } from './moduleColumns';
import type { createModuleColumns } from './moduleColumnsOfList';

type Row = { id: string; workflowModuleId: string };

// The columns the list draws for the modules. While the user looks at the list they only grow: a column which went away
// with the last row that had it would move all others, and move them back when the user scrolls back.
export const createShownColumns = ({ answers, failures }: ReturnType<typeof createModuleColumns>) => {
  const columnsOfModules = shallowRef<ModuleColumn[]>([]);
  const failedModules = shallowRef<[string, { failure: unknown; times: number }][]>([]);
  const isHeld = ref(true);

  const show = (known: ModuleColumn[], noted: string[], rows: Row[]) => {
    columnsOfModules.value = columnsOfWindow([known, ...rows.map((row) => answers.get(row.id))]);
    failedModules.value = [...failures].filter(([id]) => noted.includes(id) || rows.some((row) => row.workflowModuleId === id));
  };

  return {
    columnsOfModules,
    failedModules,
    isHeld: readonly(isHeld),
    // From here on the header stays as it is, until the columns of the new rows are known.
    hold: () => { isHeld.value = true; },
    // A new sort, filter or search starts with the columns of its own rows.
    startWith: (rows: Row[]) => {
      isHeld.value = false;
      show([], [], rows);
    },
    follow: (rows: Row[]) => {
      if (!isHeld.value) show(columnsOfModules.value, failedModules.value.map(([id]) => id), rows);
    },
  };
};
