import { Component, effect, input, signal } from '@angular/core';

type Title = { title: Record<string, string> };

@Component({
  selector: 'case-page',
  template: `
    <section>
      <h2 data-testid="form-heading">Case: {{ workflow().title['en'] }}</h2>
      <ul>
        @for (userTask of userTasks(); track userTask.title['en']) {
          <li data-testid="case-task">{{ userTask.title['en'] }}</li>
        }
      </ul>
    </section>
  `,
})
export class CasePage {
  readonly workflow = input.required<Title & { getUserTasks: (activeOnly: boolean, limited: boolean) => Promise<Title[]> }>();
  protected readonly userTasks = signal<Title[]>([]);

  constructor() {
    effect(() => void this.workflow().getUserTasks(false, false).then((loaded) => this.userTasks.set(loaded)));
  }
}
