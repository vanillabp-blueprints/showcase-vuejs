import type { Column, ColumnsOfUserTaskFunction, ColumnsOfWorkflowFunction } from '@acme/bc-module-kit';

const columnOf = (title: Column['title'], path: string, type?: Column['type']): Column => ({
  title, path, type, priority: 1, width: '10rem', show: true, sortable: false, filterable: false, resizeable: true,
});

export const userTaskListColumns: ColumnsOfUserTaskFunction = (userTask) =>
  userTask.bpmnProcessId === 'review'
    ? [
        columnOf({ en: 'Amount', de: 'Betrag' }, 'details.amount', 'value'),
        columnOf({ en: 'Created', de: 'Erstellt' }, 'createdAt', 'date'),
        // A typo of the developer: the path finds no value.
        columnOf({ en: 'Customer', de: 'Kunde' }, 'details.custmer'),
      ]
    : undefined;

export const workflowListColumns: ColumnsOfWorkflowFunction = () => [columnOf({ en: 'Title', de: 'Titel' }, 'title', 'i18n')];
