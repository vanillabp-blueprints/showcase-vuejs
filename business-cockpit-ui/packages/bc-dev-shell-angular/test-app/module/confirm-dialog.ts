import { Component, input } from '@angular/core';

@Component({
  selector: 'confirm-dialog',
  template: `
    <section>
      <p data-testid="dialog-question">{{ data().question }}</p>
      <button data-testid="dialog-yes" (click)="closeDialog()('yes')">Yes</button>
      <button data-testid="dialog-no" (click)="closeDialog()('no')">No</button>
    </section>
  `,
})
export class ConfirmDialog {
  readonly data = input.required<{ question: string }>();
  readonly closeDialog = input.required<(result?: unknown) => Promise<void>>();
}
