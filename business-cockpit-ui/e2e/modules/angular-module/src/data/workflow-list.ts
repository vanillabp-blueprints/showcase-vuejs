import { PROCESS } from '../names';

export const workflowListColumns = (workflow: { bpmnProcessId?: string }) =>
  workflow.bpmnProcessId === PROCESS
    ? [
        {
          title: { en: 'Start date', de: 'Eintritt' },
          path: 'details.startDate',
          type: 'date',
          priority: 10,
          width: '9em',
          show: true,
          sortable: true,
          filterable: true,
          resizeable: true,
        },
      ]
    : undefined;
