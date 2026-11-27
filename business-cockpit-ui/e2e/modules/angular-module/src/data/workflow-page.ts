import { names, PROCESS } from '../names';

export const workflowPage = (workflow: Record<string, unknown>) =>
  workflow.bpmnProcessId === PROCESS ? { entry: 'OnboardingPage', element: names.workflow(PROCESS, 'page') } : undefined;
