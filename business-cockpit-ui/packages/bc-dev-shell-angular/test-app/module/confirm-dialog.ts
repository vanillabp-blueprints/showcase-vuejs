import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'confirm-dialog',
  template: `
    <section>
      <p data-testid="dialog-question">{{ data().question }}</p>
      <input data-testid="dialog-remark" aria-label="Remark" />
      <button data-testid="dialog-notify" (click)="showNotification()({ level: 'info', text: 'Checked' })">Check</button>
      <button data-testid="dialog-yes" (click)="closeDialog()('yes')">Yes</button>
      <button data-testid="dialog-no" (click)="closeDialog()('no')">No</button>
    </section>
  `,
})
export class ConfirmDialog {
  readonly data = input.required<{ question: string }>();
  readonly showNotification = input.required<BcElementProps['showNotification']>();
  readonly closeDialog = input.required<(result?: unknown) => Promise<void>>();
}
