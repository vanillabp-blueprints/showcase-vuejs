import { useEffect, useState } from 'react';
import { tableOfColumns, type EntryOfColumns } from '@acme/bc-module-host';
import type { ColumnsOfUserTaskFunction, ColumnsOfWorkflowFunction } from '@acme/bc-module-kit';
import { loadBlockOfUserTasks, loadBlockOfWorkflows } from './devShellClients.js';

export interface ColumnsPageProps {
  workflowModuleId: string;
  language: string;
  /** The data entry of the module which returns the columns of a user task row. */
  userTaskListColumns?: ColumnsOfUserTaskFunction;
  /** The data entry of the module which returns the columns of a case row. */
  workflowListColumns?: ColumnsOfWorkflowFunction;
}

type ColumnsOf = ColumnsOfUserTaskFunction | ColumnsOfWorkflowFunction;

function TableOfColumns({ testId, entries, columnsOf, language }: { testId: string; entries: EntryOfColumns[]; columnsOf: ColumnsOf; language: string }) {
  const { heads, rows } = tableOfColumns(entries, columnsOf as never, language);
  return (
    <table data-testid={testId} className="dev-shell-columns-table">
      <thead>
        <tr>
          <th>Title</th>
          {heads.map(({ title, path }) => <th key={path}>{title}<br /><code>{path}</code></th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ title, cells, paths }, index) => (
          <tr key={entries[index].id}>
            <td>{title}</td>
            {cells === undefined
              ? <td colSpan={Math.max(1, heads.length)}>The module has no columns for this entry.</td>
              : cells.map((cell, column) => cell.empty
                ? <td key={paths[column]} className="dev-shell-empty-cell" title={`No value at ${paths[column]}`}>∅</td>
                : <td key={paths[column]}>{cell.text}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SectionOfColumns({ title, testId, entries, columnsOf, entryName, language }: { title: string; testId: string; entries: EntryOfColumns[]; columnsOf?: ColumnsOf; entryName: string; language: string }) {
  return (
    <>
      <h2>{title}</h2>
      {columnsOf === undefined
        ? <p role="note">The manifest of the module names no {entryName} entry, so there are no columns to show.</p>
        : <TableOfColumns testId={testId} entries={entries} columnsOf={columnsOf} language={language} />}
    </>
  );
}

/**
 * The columns the module's data entries return for the first block of user tasks and of cases of the
 * chosen module, one table each. A wrong `path` shows up here as a marked empty cell.
 */
export function ColumnsPage({ workflowModuleId, language, userTaskListColumns, workflowListColumns }: ColumnsPageProps) {
  const [userTasks, setUserTasks] = useState<EntryOfColumns[]>([]);
  const [workflows, setWorkflows] = useState<EntryOfColumns[]>([]);
  useEffect(() => {
    void loadBlockOfUserTasks(0, [workflowModuleId]).then((block) => setUserTasks(block.entries as EntryOfColumns[]));
    void loadBlockOfWorkflows(0, [workflowModuleId]).then((block) => setWorkflows(block.entries as EntryOfColumns[]));
  }, [workflowModuleId]);
  return (
    <div className="dev-shell-columns">
      <SectionOfColumns title="User tasks" testId="columns-of-user-tasks" entries={userTasks} columnsOf={userTaskListColumns} entryName="UserTaskList" language={language} />
      <SectionOfColumns title="Cases" testId="columns-of-workflows" entries={workflows} columnsOf={workflowListColumns} entryName="WorkflowList" language={language} />
    </div>
  );
}
