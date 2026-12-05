import { PROCESS } from '../names.js';

const column = (title, path, priority, type) => ({
  title,
  path,
  type,
  priority,
  width: '10em',
  show: true,
  sortable: true,
  filterable: true,
  resizeable: true,
});

export const workflowListColumns = (workflow) =>
  workflow.bpmnProcessId === PROCESS
    ? [column({ en: 'Applicant', de: 'Antragsteller' }, 'details.applicant', 10), column({ en: 'Applied', de: 'Beantragt' }, 'details.appliedAt', 20, 'date')]
    : undefined;
