import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import {
  addressOf, areasOf, createPageBus, createShellActions, isEntryKind, languagesOfCockpit, pagesOfHeader, parseAddress, prefixWithHyphenOf, propertiesOfPart, whyNameIsRefused,
  type UserTaskFormFunction, type WorkflowPageFunction,
} from '@acme/bc-module-host';
import { connectToSimulator, loadBlockOfUserTasks, loadBlockOfWorkflows, loadUserTask, loadUserTasksOfWorkflow, loadWorkflow, type BlockOf } from './devShellClients.js';
import { createPartElement, setStyleOfModule, type PartComponent } from './hostElements.js';
import { DevShellOverlays } from './DevShellOverlays.js';
import { EntryChooser, type ChooserEntry } from './EntryChooser.js';
import { currentDialog, setDialog, showToast } from './overlays.js';
import { installShellStyle } from './shellStyle.js';

export interface DevShellProps {
  /** The address of the dev shell simulator, without a path; empty: the origin of the page. */
  simulatorAddress?: string;
  workflowModuleId: string;
  /** The data entry of the module which names the web components of a user task. */
  userTaskForm?: UserTaskFormFunction;
  /** The data entry of the module which names the web components of a case. */
  workflowPage?: WorkflowPageFunction;
  /** The components of the module by web component name, imported from their source files. */
  components: Record<string, PartComponent>;
  /** The style text of the module's components, which each part writes into its shadow root. */
  style?: string;
  /** The language the dev shell starts in; the developer chooses another one in the header. */
  language?: string;
}

type EntryOfList = { id: string; title: { [language: string]: string } };

/**
 * The dev shell: the page of a user task and the page of a case with the components of one
 * workflow module in it, with the data of the GUI API of the simulator.
 */
@Component({
  selector: 'dev-shell-app',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EntryChooser, DevShellOverlays],
  template: `
    <header class="dev-shell-bar">
      <span class="dev-shell-title">Dev shell of {{ props().workflowModuleId }}</span>
      <nav class="dev-shell-header-controls">
        @for (shown of pages; track shown.kind) {
          <a [href]="shown.path" [attr.aria-current]="address().kind === shown.kind ? 'page' : null" (click)="follow($event, shown.path)">{{ shown.label }}</a>
        }
        @if (isEntryPage()) {
          <dev-shell-entry-chooser
            [label]="address().kind === 'tasks' ? 'User task' : 'Case'"
            [entries]="entriesOfChooser()"
            [chosenId]="address().id"
            [hasMore]="hasMore()"
            (chosen)="choose($event)"
            (more)="loadMore()"
            (searching)="searchFor($event)"
          />
        }
      </nav>
      <div class="dev-shell-spacer"></div>
      <select class="dev-shell-language" aria-label="Language" (change)="language.set($any($event.target).value)">
        @for (option of languages; track option.value) {
          <option [value]="option.value" [selected]="option.value === language()">{{ option.title }}</option>
        }
      </select>
    </header>
    <main>
      @if (isEntryPage()) {
        <div #page [class]="address().kind === 'tasks' ? 'task-page' : 'case-page'" [attr.data-testid]="address().kind === 'tasks' ? 'task-page' : 'case-page'">
          @if (note()) {
            <p class="dev-shell-note" role="status">{{ note() }}</p>
          }
          <div data-area="all" class="area all"></div>
          <div data-area="body" class="area body"></div>
          <div class="column">
            <div data-area="information" class="area information"></div>
            <div data-area="actions" class="area actions"></div>
          </div>
        </div>
      } @else {
        <div class="dev-shell-page"><p>Choose a user task or a case of {{ props().workflowModuleId }} above.</p></div>
      }
    </main>
    <dev-shell-overlays />
  `,
})
export class DevShellApp {
  readonly props = input.required<DevShellProps>();

  protected readonly pages = pagesOfHeader.filter((shown) => shown.kind !== 'columns');
  protected readonly languages = languagesOfCockpit;
  protected readonly address = signal(parseAddress(location.pathname));
  protected readonly language = signal('en');
  protected readonly entries = signal<EntryOfList[]>([]);
  protected readonly hasMore = signal(false);
  protected readonly note = signal('');
  protected readonly entriesOfChooser = computed<ChooserEntry[]>(() => {
    const language = this.language();
    return this.entries().map((entry) => ({ id: entry.id, title: entry.title[language] ?? entry.title['en'] ?? entry.id }));
  });

  private readonly page = viewChild<ElementRef<HTMLDivElement>>('page');
  private readonly pageBus = createPageBus();
  private readonly drawn: HTMLElement[] = [];
  private nextPage = 0;

  constructor() {
    const followBrowser = () => this.address.set(parseAddress(location.pathname));
    addEventListener('popstate', followBrowser);
    inject(DestroyRef).onDestroy(() => removeEventListener('popstate', followBrowser));

    // The clients and the styles are set up before anything is asked or drawn.
    effect(() => {
      const { simulatorAddress = '', style = '', language = 'en' } = this.props();
      connectToSimulator(simulatorAddress);
      installShellStyle();
      setStyleOfModule(style);
      untracked(() => this.language.set(language));
    });
    effect(() => this.loadFirstBlock());
    effect((onCleanup) => this.drawPage(onCleanup));
    // A part which stays on the page while the developer chooses another language gets it.
    effect(() => {
      const language = this.language();
      this.drawn.forEach((element) => Object.assign(element, { language }));
    });
  }

  protected isEntryPage = () => isEntryKind(this.address().kind);

  protected choose(id: string): void {
    const kind = this.address().kind;
    if (isEntryKind(kind)) this.goTo(addressOf(kind, id));
  }

  protected goTo = (path: string): void => {
    history.pushState({}, '', path);
    this.address.set(parseAddress(path));
  };

  protected follow(event: Event, path: string): void {
    event.preventDefault();
    this.goTo(path);
  }

  protected async loadMore(): Promise<void> {
    const kind = this.address().kind;
    const block: BlockOf<EntryOfList> = await (kind === 'tasks' ? loadBlockOfUserTasks(this.nextPage) : loadBlockOfWorkflows(this.nextPage));
    this.nextPage += 1;
    this.entries.update((before) => [...before, ...block.entries]);
    this.hasMore.set(block.hasMore);
  }

  // A search looks at every entry, so the blocks not yet loaded are loaded first.
  protected async searchFor(searched: string): Promise<void> {
    while (searched && this.nextPage > 0 && this.hasMore()) await this.loadMore();
  }

  private loadFirstBlock(): void {
    const kind = this.address().kind;
    if (!isEntryKind(kind)) return;
    untracked(() => {
      this.entries.set([]);
      this.nextPage = 0;
      void this.loadMore();
    });
  }

  private clearAreas(): void {
    this.pageBus.clear();
    this.drawn.splice(0).forEach((element) => element.remove());
    this.note.set('');
  }

  private drawPage(onCleanup: (cleanup: () => void) => void): void {
    const { kind, id } = this.address();
    const page = this.page()?.nativeElement;
    const props = this.props();
    untracked(() => {
      let current = true;
      onCleanup(() => { current = false; });
      this.clearAreas();
      if (id === undefined || !page || !isEntryKind(kind)) return;
      void this.drawParts(page, kind, id, props, () => current);
    });
  }

  private async drawParts(page: HTMLElement, kind: 'tasks' | 'workflows', id: string, props: DevShellProps, isCurrent: () => boolean): Promise<void> {
    const { workflowModuleId, userTaskForm, workflowPage, components } = props;
    const isTask = kind === 'tasks';
    const data = isTask ? await loadUserTask(id) : await loadWorkflow(id);
    if (!isCurrent()) return;
    const parts = isTask ? userTaskForm?.(data as never) : workflowPage?.(data as never);
    if (parts === undefined) {
      this.note.set(`The module ${workflowModuleId} has no ${isTask ? 'form' : 'page'} for this ${isTask ? 'user task' : 'case'}.`);
      return;
    }
    const areas = areasOf(parts);
    // The cockpit draws nothing of a page with a name of another module, and says so with this note.
    const prefix = prefixWithHyphenOf(workflowModuleId);
    const refused = Object.values(areas).find((name) => whyNameIsRefused(name, prefix, []) !== undefined);
    if (refused !== undefined) {
      this.note.set(`The module ${workflowModuleId} named the web component ${refused}, which the cockpit does not accept. A name of this module has to start with ${prefix}.`);
      return;
    }
    const actions = createShellActions({
      workflowModuleId,
      components,
      language: () => this.language(),
      currentUser: () => undefined,
      pageActions: this.pageBus.actions,
      goTo: this.goTo,
      overlays: { showToast, dialog: currentDialog, setDialog },
      createPart: createPartElement,
      loadUserTask,
      loadUserTasksOfWorkflow,
    });
    for (const [area, name] of Object.entries(areas)) {
      const component = components[name];
      if (component === undefined) {
        this.note.set(`No component was handed over for the web component "${name}".`);
        continue;
      }
      const context = { [isTask ? 'userTask' : 'workflow']: data, area, language: this.language(), currentUser: undefined, workflowModule: { id: workflowModuleId } };
      const host = createPartElement(name, component, { ...propertiesOfPart(isTask ? 'userTaskArea' : 'workflowArea', context), workflowModule: context.workflowModule }, actions);
      this.pageBus.join(area, host);
      page.querySelector(`[data-area="${area}"]`)?.append(host);
      this.drawn.push(host);
    }
  }
}
