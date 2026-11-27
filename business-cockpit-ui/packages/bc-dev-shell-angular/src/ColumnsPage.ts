import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { tableOfColumns, type EntryOfColumns } from '@acme/bc-module-host';
import type { ColumnsOfUserTaskFunction, ColumnsOfWorkflowFunction } from '@acme/bc-module-kit';
import { loadBlockOfUserTasks, loadBlockOfWorkflows } from './devShellClients.js';

type ColumnsOf = ColumnsOfUserTaskFunction | ColumnsOfWorkflowFunction;

/**
 * The columns the module's data entries return for the first block of user tasks and of cases of the
 * chosen module, one table each. A wrong `path` shows up here as a marked empty cell.
 */
@Component({
  selector: 'dev-shell-columns-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dev-shell-page dev-shell-columns">
      @for (section of sections(); track section.testId) {
        <h2>{{ section.title }}</h2>
        @if (section.table === undefined) {
          <p role="note">The manifest of the module names no {{ section.entryName }} entry, so there are no columns to show.</p>
        } @else {
          <table [attr.data-testid]="section.testId" class="dev-shell-columns-table">
            <thead>
              <tr>
                <th>Title</th>
                @for (head of section.table.heads; track head.path) {
                  <th>{{ head.title }}<br /><code>{{ head.path }}</code></th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of section.table.rows; track $index) {
                <tr>
                  <td>{{ row.title }}</td>
                  @if (row.cells === undefined) {
                    <td [attr.colspan]="max(1, section.table.heads.length)">The module has no columns for this entry.</td>
                  } @else {
                    @for (cell of row.cells; track $index) {
                      @if (cell.empty) {
                        <td class="dev-shell-empty-cell" [title]="'No value at ' + row.paths[$index]">∅</td>
                      } @else {
                        <td>{{ cell.text }}</td>
                      }
                    }
                  }
                </tr>
              }
            </tbody>
          </table>
        }
      }
    </div>
  `,
})
export class ColumnsPage {
  readonly workflowModuleId = input.required<string>();
  readonly language = input.required<string>();
  /** The data entry of the module which returns the columns of a user task row. */
  readonly userTaskListColumns = input<ColumnsOfUserTaskFunction>();
  /** The data entry of the module which returns the columns of a case row. */
  readonly workflowListColumns = input<ColumnsOfWorkflowFunction>();

  private readonly userTasks = signal<EntryOfColumns[]>([]);
  private readonly workflows = signal<EntryOfColumns[]>([]);

  protected readonly max = Math.max;
  protected readonly sections = computed(() => {
    const language = this.language();
    const tableOf = (entries: EntryOfColumns[], columnsOf: ColumnsOf | undefined) =>
      columnsOf === undefined ? undefined : tableOfColumns(entries, columnsOf as never, language);
    return [
      { title: 'User tasks', testId: 'columns-of-user-tasks', entryName: 'UserTaskList', table: tableOf(this.userTasks(), this.userTaskListColumns()) },
      { title: 'Cases', testId: 'columns-of-workflows', entryName: 'WorkflowList', table: tableOf(this.workflows(), this.workflowListColumns()) },
    ];
  });

  constructor() {
    effect(() => {
      const moduleId = this.workflowModuleId();
      void loadBlockOfUserTasks(0, [moduleId]).then((block) => this.userTasks.set(block.entries as EntryOfColumns[]));
      void loadBlockOfWorkflows(0, [moduleId]).then((block) => this.workflows.set(block.entries as EntryOfColumns[]));
    });
  }
}
