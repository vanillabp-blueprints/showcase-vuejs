import { PROCESS } from '../names.js';

const column = (title, path, priority) => ({
  title,
  path,
  priority,
  width: '10em',
  show: true,
  sortable: true,
  filterable: true,
  resizeable: true,
});

export const userTaskListColumns = (userTask) =>
  userTask.bpmnProcessId === PROCESS
    ? [column({ en: 'Pick-up', de: 'Abholung' }, 'details.pickUp', 10), column({ en: 'Risk', de: 'Risiko' }, 'details.risk', 20)]
    : undefined;
