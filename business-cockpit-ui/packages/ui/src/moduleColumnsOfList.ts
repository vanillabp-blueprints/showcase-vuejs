import { reactive } from 'vue';
import { askRow, rowLoadsEsModules } from './rowParts';
import type { EXPORT_NAMES } from '@acme/bc-module-host';
import type { UserTask } from './generated/official-gui-api';
import type { ModuleColumn } from './moduleColumns';

type Row = Pick<UserTask, 'id' | 'workflowModuleId' | 'uiUriType'>;

// What the list knows of the columns of its rows: the answer per row, and the modules whose list part failed.
// The list part to ask is the one of the kind of rows the list shows now.
export const createModuleColumns = (listPart: () => keyof typeof EXPORT_NAMES) => {
  const answers = reactive(new Map<string, ModuleColumn[] | undefined>());
  const failures = reactive(new Map<string, { failure: unknown; times: number }>());
  const asked = new Map<string, Promise<void>>();
  const failedBefore = new Map<string, number>();

  // Resolves once the module has answered for the row or its list part has failed. A row is asked once.
  const ask = (row: Row): Promise<void> => {
    if (!rowLoadsEsModules(row) || failures.has(row.workflowModuleId)) return Promise.resolve();
    if (!asked.has(row.id)) asked.set(row.id, answerFor(row));
    return asked.get(row.id)!;
  };
  const answerFor = async (row: Row) => {
    try {
      answers.set(row.id, (await askRow(row, listPart(), row)) as ModuleColumn[] | undefined);
    } catch (failure) {
      failures.set(row.workflowModuleId, { failure, times: (failedBefore.get(row.workflowModuleId) ?? 0) + 1 });
      failedBefore.set(row.workflowModuleId, failures.get(row.workflowModuleId)!.times);
    }
  };

  // The rows of a module which failed ask again; the others keep their answers.
  const retry = (workflowModuleId: string, rows: Row[]) => {
    failures.delete(workflowModuleId);
    rows.filter((row) => row.workflowModuleId === workflowModuleId).forEach((row) => asked.delete(row.id));
    rows.forEach(ask);
  };

  return { answers, failures, ask, retry };
};
