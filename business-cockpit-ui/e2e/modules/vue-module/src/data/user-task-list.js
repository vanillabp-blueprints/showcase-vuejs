import { PROCESS } from '../names.js';

export const userTaskListColumns = (userTask) =>
  userTask.bpmnProcessId === PROCESS
    ? [
        {
          title: { en: 'Amount', de: 'Betrag' },
          path: 'details.amount',
          priority: 10,
          width: '8em',
          show: true,
          sortable: true,
          filterable: false,
          resizeable: true,
        },
      ]
    : undefined;
