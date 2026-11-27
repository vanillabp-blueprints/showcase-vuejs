import { defineComponent, h, ref, watch, type PropType } from 'vue';
import { VTable } from 'vuetify/components';
import type { Column, ColumnsOfUserTaskFunction, ColumnsOfWorkflowFunction, GuiApiData } from '@acme/bc-module-kit';
import { loadBlockOfUserTasks, loadBlockOfWorkflows } from './devShellClients.js';
import { cellOfColumn } from './cellOfColumn.js';

type Entry = GuiApiData & { id: string; title: { [language: string]: string } };
type RowOfTable = { entry: Entry; columns: Column[] | undefined };

const textOf = (map: Record<string, string>, language: string): string => map[language] ?? map.en ?? Object.values(map)[0] ?? '';

/**
 * The columns the module's data entries return for the first block of user tasks and of cases of the
 * chosen module, one table each. A wrong `path` shows up here as a marked empty cell.
 */
export const ColumnsPage = defineComponent({
  name: 'ColumnsPage',
  props: {
    workflowModuleId: { type: String, required: true },
    language: { type: String, required: true },
    userTaskListColumns: { type: Function as PropType<ColumnsOfUserTaskFunction>, default: undefined },
    workflowListColumns: { type: Function as PropType<ColumnsOfWorkflowFunction>, default: undefined },
  },
  setup(props) {
    const userTasks = ref<RowOfTable[]>([]);
    const workflows = ref<RowOfTable[]>([]);

    const rowsOf = (entries: Entry[], columnsOf: ((entry: GuiApiData) => Column[] | undefined) | undefined): RowOfTable[] =>
      entries.map((entry) => ({ entry, columns: columnsOf?.(entry) }));

    watch(
      () => props.workflowModuleId,
      async (moduleId) => {
        userTasks.value = rowsOf((await loadBlockOfUserTasks(0, [moduleId])).entries as Entry[], props.userTaskListColumns);
        workflows.value = rowsOf((await loadBlockOfWorkflows(0, [moduleId])).entries as Entry[], props.workflowListColumns);
      },
      { immediate: true },
    );

    const tableOf = (testId: string, rows: RowOfTable[]) => {
      const shown = rows.find((row) => row.columns !== undefined)?.columns ?? [];
      return h(VTable, { 'data-testid': testId }, () => [
        h('thead', h('tr', [
          h('th', 'Title'),
          ...shown.map((column) => h('th', [textOf(column.title, props.language), h('br'), h('code', column.path)])),
        ])),
        h('tbody', rows.map(({ entry, columns }) =>
          h('tr', [
            h('td', textOf(entry.title, props.language)),
            columns === undefined
              ? h('td', { colspan: Math.max(1, shown.length) }, 'The module has no columns for this entry.')
              : columns.map((column) => {
                  const cell = cellOfColumn(entry, column, props.language);
                  return cell.empty
                    ? h('td', { class: 'dev-shell-empty-cell', title: `No value at ${column.path}` }, '∅')
                    : h('td', cell.text);
                }),
          ]))),
      ]);
    };

    const sectionOf = (title: string, testId: string, rows: RowOfTable[], columnsOf: unknown, entryName: string) => [
      h('h2', title),
      columnsOf === undefined ? h('p', { role: 'note' }, `The manifest of the module names no ${entryName} entry, so there are no columns to show.`) : tableOf(testId, rows),
    ];

    return () =>
      h('div', { class: 'dev-shell-columns' }, [
        ...sectionOf('User tasks', 'columns-of-user-tasks', userTasks.value, props.userTaskListColumns, 'UserTaskList'),
        ...sectionOf('Cases', 'columns-of-workflows', workflows.value, props.workflowListColumns, 'WorkflowList'),
      ]);
  },
});
