import type { UserTask } from './generated/official-gui-api';

const isWholeAddress = (uiUri: string): boolean => /^https?:\/\//.test(uiUri);

// A whole address is used as it is; any other value is a path of the workflow module, which the cockpit serves below /wm/<id>/.
export const addressOfTask = ({ workflowModuleId, uiUri }: Pick<UserTask, 'workflowModuleId' | 'uiUri'>): string =>
  isWholeAddress(uiUri) ? uiUri : `/wm/${workflowModuleId}/${uiUri.replace(/^\//, '')}`;
