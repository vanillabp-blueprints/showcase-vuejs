import { UI_URI_TYPE_ES_MODULES, type EXPORT_NAMES } from '@acme/bc-module-host';
import type { UserTask } from './generated/official-gui-api';
import { moduleHost, registerLateModule } from './moduleHost';

type Row = Pick<UserTask, 'workflowModuleId' | 'uiUriType'>;

// Only the type of a row decides how it opens, never the form of its address.
export const rowLoadsEsModules = (row: Row): boolean => row.uiUriType === UI_URI_TYPE_ES_MODULES;

// The module of a row that loads its parts is in the registry before the first part of it is asked for.
export const prepareRow = (row: Row): Promise<void> =>
  rowLoadsEsModules(row) ? registerLateModule(row.workflowModuleId) : Promise.resolve();

// The one way a row asks the module it comes from.
export const askRow = async (row: Row, entry: keyof typeof EXPORT_NAMES, ...args: unknown[]) => {
  await prepareRow(row);
  return moduleHost.ask(row.workflowModuleId, entry, ...args);
};
