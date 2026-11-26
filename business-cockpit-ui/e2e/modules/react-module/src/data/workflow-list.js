import { PROCESS } from '../names.js';

export const workflowListColumns = (workflow) =>
  workflow.bpmnProcessId === PROCESS
    ? [
        {
          title: { en: 'Passenger', de: 'Fahrgast' },
          path: 'details.passenger',
          priority: 10,
          width: '12em',
          show: true,
          sortable: true,
          filterable: true,
          resizeable: true,
        },
      ]
    : undefined;
