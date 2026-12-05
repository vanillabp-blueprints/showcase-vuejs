// What a workflow module does at the cockpit, done at the simulator: tests and fixtures set up their data through the BPMS API
// over HTTP, never inside the process of the simulator.

export interface UserTaskReport {
  userTaskId: string;
  timestamp: string;
  workflowModuleId: string;
  bpmnProcessId: string;
  taskDefinition: string;
  title: Record<string, string>;
  uiUriType: string;
  /** Where the form is found; `/form` if the report names none. */
  uiUriPath?: string;
  workflowId?: string;
  assignee?: string;
  candidateUsers?: string[];
  candidateGroups?: string[];
  details?: Record<string, unknown>;
}

export interface WorkflowReport {
  workflowId: string;
  timestamp: string;
  workflowModuleId: string;
  bpmnProcessId: string;
  title: Record<string, string>;
  uiUriType: string;
  uiUriPath?: string;
  details?: Record<string, unknown>;
}

/** Sends one report to the BPMS API below `address`; an answer other than 200 is an error which carries the answer of the simulator. */
export const sendReport = async (address: string, path: string, report: object): Promise<void> => {
  const answer = await fetch(`${address}/bpms/api/v1_1${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) });
  if (!answer.ok) throw new Error(`POST ${path} was refused with ${answer.status}: ${await answer.text()}`);
};

export const registerWorkflowModule = (address: string, id: string, accessibleToGroups: string[] = []) =>
  sendReport(address, `/workflow-module/${encodeURIComponent(id)}`, { id, uri: `/wm/${id}`, accessibleToGroups });

export const reportUserTaskCreated = (address: string, report: UserTaskReport) =>
  sendReport(address, '/usertask/created', { id: `created-${report.userTaskId}`, uiUriPath: '/form', ...report });

export const reportWorkflowCreated = (address: string, report: WorkflowReport) =>
  sendReport(address, '/workflow/created', { id: `created-${report.workflowId}`, uiUriPath: '/form', ...report });
