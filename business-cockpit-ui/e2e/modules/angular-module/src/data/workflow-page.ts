import { names, PROCESS } from '../names';

export const workflowPage = (workflow: { bpmnProcessId?: string }) =>
  workflow.bpmnProcessId === PROCESS ? { entry: 'OnboardingPage', element: names.workflow(PROCESS, 'page') } : undefined;
