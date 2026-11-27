import type { WorkflowPageFunction } from '@acme/bc-module-kit';
import { casePageName, PROCESS } from './names';

export const workflowPage: WorkflowPageFunction = (workflow) =>
  workflow.bpmnProcessId === PROCESS ? { entry: 'CasePage', element: casePageName } : undefined;
