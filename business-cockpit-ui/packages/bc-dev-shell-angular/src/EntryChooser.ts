import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

export interface ChooserEntry {
  id: string;
  title: string;
}

/** The drop-down of user tasks or cases: a searchable combobox whose list ends with a button for the next block. */
@Component({
  selector: 'dev-shell-entry-chooser',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dev-shell-entry">
      <input
        role="combobox"
        [attr.aria-label]="label()"
        [attr.aria-expanded]="open()"
        aria-controls="dev-shell-entries"
        [placeholder]="label()"
        [value]="open() ? searched() : chosenTitle()"
        (click)="open.set(true)"
        (input)="search($event)"
      />
      @if (open()) {
        <ul id="dev-shell-entries" role="listbox" [attr.aria-label]="label()">
          @for (entry of shown(); track entry.id) {
            <li role="option" [attr.aria-selected]="entry.id === chosenId()" (click)="choose(entry.id)">{{ entry.title }}</li>
          }
          @if (hasMore()) {
            <li role="presentation"><button type="button" (click)="more.emit()">More</button></li>
          }
        </ul>
      }
    </div>
  `,
})
export class EntryChooser {
  readonly label = input.required<string>();
  readonly entries = input.required<ChooserEntry[]>();
  readonly chosenId = input<string>();
  readonly hasMore = input(false);
  readonly chosen = output<string>();
  readonly more = output<void>();
  /** Emitted when the developer types: the entries not yet loaded have to be loaded for the search. */
  readonly searching = output<string>();

  protected readonly open = signal(false);
  protected readonly searched = signal('');
  protected readonly chosenTitle = computed(() => this.entries().find((entry) => entry.id === this.chosenId())?.title ?? '');
  protected readonly shown = computed(() => this.entries().filter((entry) => entry.title.toLowerCase().includes(this.searched().toLowerCase())));

  protected search(event: Event): void {
    const typed = (event.target as HTMLInputElement).value;
    this.open.set(true);
    this.searched.set(typed);
    this.searching.emit(typed);
  }

  protected choose(id: string): void {
    this.open.set(false);
    this.searched.set('');
    this.chosen.emit(id);
  }
}
