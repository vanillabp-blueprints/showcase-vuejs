import { Component, input } from '@angular/core';

@Component({
  selector: 'reset-page',
  template: `
    <section>
      <h2>Reset the data</h2>
      <p data-testid="reset-user">User {{ currentUser()?.id ?? 'nobody' }}</p>
      <p data-testid="reset-language">Language {{ language() }}</p>
    </section>
  `,
})
export class ResetPage {
  readonly currentUser = input<{ id?: string }>();
  readonly language = input.required<string>();
}
