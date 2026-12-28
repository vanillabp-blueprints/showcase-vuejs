import { ref, shallowRef } from 'vue';
import { columnsOfWindow, type ModuleColumn } from './moduleColumns';
import type { createModuleColumns } from './moduleColumnsOfList';

type Row = { id: string; workflowModuleId: string };

// The columns the list draws for the modules: those of the rows it holds. They change only when the list says so, so that
// columns which go and columns which come do it in one step.
export const createShownColumns = ({ answers, failures }: ReturnType<typeof createModuleColumns>) => {
  const columnsOfModules = shallowRef<ModuleColumn[]>([]);
  const failedModules = shallowRef<[string, { failure: unknown; times: number }][]>([]);
  // While the rows of a new look are on their way the old header stays alone.
  const waitsForRows = ref(true);

  return {
    columnsOfModules,
    failedModules,
    waitsForRows,
    showColumnsOf: (rows: Row[]) => {
      columnsOfModules.value = columnsOfWindow(rows.map((row) => answers.get(row.id)));
      failedModules.value = [...failures].filter(([id]) => rows.some((row) => row.workflowModuleId === id));
    },
  };
};
