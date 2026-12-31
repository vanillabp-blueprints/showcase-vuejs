import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { addressOfDevShellPage, titleOfPage, whyNoModulesAreShown } from '@acme/bc-module-host';
import type { DevShellPage } from './devShellPages.js';

const FIRST_LANGUAGE = 'en';

/**
 * The start page: the way to each part and each extension point, to the columns and to the pages of
 * the module, and the workflow modules the chosen user sees.
 */
@Component({
  selector: 'dev-shell-start-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dev-shell-page dev-shell-start">
      <h2>Parts of the module</h2>
      <ul>
        <li><a href="/tasks" (click)="follow($event, '/tasks')">User tasks</a></li>
        <li><a href="/workflows" (click)="follow($event, '/workflows')">Cases</a></li>
      </ul>
      <h2>Extension points</h2>
      <ul>
        <!-- The header of the module is drawn in the header of every page. -->
        <li><a href="/tasks" (click)="follow($event, '/tasks')">Header</a></li>
        <li><a href="/columns" (click)="follow($event, '/columns')">Columns of the lists</a></li>
      </ul>
      @if (devShellPages().length > 0) {
        <h2>Pages of the dev shell</h2>
      }
      <ul>
        @for (page of links(); track page.id) {
          <li><a [href]="page.path" (click)="follow($event, page.path)">{{ page.title }}</a></li>
        }
      </ul>
      <h2>Workflow modules</h2>
      @if (whyNoModules(); as why) {
        <p role="status">{{ why }}</p>
      } @else {
        <select aria-label="Workflow module" (change)="chooseModule.emit($any($event.target).value)">
          @for (id of moduleIds(); track id) {
            <option [value]="id" [selected]="id === workflowModuleId()">{{ id }}</option>
          }
        </select>
        <ul class="dev-shell-modules">
          @for (id of moduleIds(); track id) {
            <li>{{ id }}</li>
          }
        </ul>
      }
    </div>
  `,
})
export class StartPage {
  readonly workflowModuleId = input.required<string>();
  readonly isUserChosen = input.required<boolean>();
  /** The ids of the workflow modules the chosen user sees. */
  readonly moduleIds = input.required<string[]>();
  readonly language = input.required<string>();
  readonly devShellPages = input.required<DevShellPage[]>();
  readonly goTo = output<string>();
  readonly chooseModule = output<string>();

  protected readonly whyNoModules = computed(() => whyNoModulesAreShown(this.isUserChosen(), this.moduleIds()));

  protected readonly links = computed(() =>
    this.devShellPages().map((page) => ({ id: page.id, path: addressOfDevShellPage(page.id), title: titleOfPage(page, this.language(), FIRST_LANGUAGE) })));

  protected follow(event: Event, path: string): void {
    event.preventDefault();
    this.goTo.emit(path);
  }
}
