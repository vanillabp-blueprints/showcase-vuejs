import { names, PROCESS } from '../names.js';

export const workflowPage = (workflow) =>
  workflow.bpmnProcessId === PROCESS ? { entry: 'RidePage', element: names.workflow(PROCESS, 'page') } : undefined;
