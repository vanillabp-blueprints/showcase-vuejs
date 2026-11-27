import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'review-form',
  template: `
    <section>
      <h2 data-testid="form-heading">Review: {{ userTask().title['en'] }}</h2>
      <p data-testid="form-amount">Amount {{ userTask().details?.amount }}</p>
      <p data-testid="form-language">Language {{ language() }}</p>
      <button data-testid="notify" (click)="showNotification()({ level: 'success', text: 'Saved' })">Notify</button>
      <button data-testid="notify-sticky" (click)="showNotification()({ level: 'warning', text: 'Look here', sticky: true })">Notify sticky</button>
    </section>
  `,
})
export class ReviewForm {
  readonly userTask = input.required<{ title: Record<string, string>; details?: { amount?: number } }>();
  readonly language = input.required<string>();
  readonly showNotification = input.required<BcElementProps['showNotification']>();
}
