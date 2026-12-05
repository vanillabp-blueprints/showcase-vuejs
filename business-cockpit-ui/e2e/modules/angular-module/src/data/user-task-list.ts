import { PROCESS } from '../names';

export const userTaskListColumns = (userTask: { bpmnProcessId?: string }) =>
  userTask.bpmnProcessId === PROCESS
    ? [
        {
          title: { en: 'Employee', de: 'Mitarbeiter' },
          path: 'details.employee',
          type: 'person',
          priority: 10,
          width: '10em',
          show: true,
          sortable: false,
          filterable: true,
          resizeable: true,
        },
      ]
    : undefined;
