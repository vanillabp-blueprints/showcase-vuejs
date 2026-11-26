import type { WorkflowEvent } from './generated/cockpit-gui-api';

const listeners = new Set<(events: WorkflowEvent[]) => void>();

// The page of a case hears the events of the server; the returned call ends the hearing.
export const whenServerReportsCaseChange = (listener: (events: WorkflowEvent[]) => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const tellCaseListeners = (events: WorkflowEvent[]): void => listeners.forEach((listener) => listener(events));
