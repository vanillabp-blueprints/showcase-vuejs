import { Component, computed, input, signal } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';
import { confirmDialogName } from '../../../bc-dev-shell-vue/test-app/module/names';

@Component({
  selector: 'review-form',
  styles: `h2 { text-decoration-line: underline; }`,
  template: `
    <section>
      <h2 data-testid="form-heading">Review: {{ userTask().title['en'] }}</h2>
      <p data-testid="form-amount">Amount {{ userTask().details?.amount }}</p>
      <p data-testid="form-language">Language {{ language() }}</p>
      <p data-testid="form-user">User {{ userLabel() }}</p>
      <button data-testid="notify" (click)="showNotification()({ level: 'success', text: 'Saved' })">Notify</button>
      <button data-testid="notify-sticky" (click)="showNotification()({ level: 'warning', text: 'Look here', sticky: true })">Notify sticky</button>
      <button data-testid="open-dialog" (click)="attempt(openIt)">Open dialog</button>
      <button data-testid="claim" (click)="attempt(claim)">Claim</button>
      <button data-testid="unknown" (click)="attempt(askUnknown)">Unknown</button>
      <p data-testid="outcome">{{ outcome() }}</p>
    </section>
  `,
})
export class ReviewForm {
  readonly userTask = input.required<{ title: Record<string, string>; details?: { amount?: number }; claim: () => Promise<void> }>();
  readonly language = input.required<string>();
  readonly currentUser = input<{ id: string; groups?: { id: string }[] }>();
  readonly showNotification = input.required<BcElementProps['showNotification']>();
  readonly openDialog = input.required<BcElementProps['openDialog']>();
  readonly request = input.required<BcElementProps['request']>();
  protected readonly outcome = signal('');
  protected readonly userLabel = computed(() => {
    const user = this.currentUser();
    return `${user?.id ?? 'nobody'}${user?.groups?.length ? ` groups ${user.groups.map((group) => group.id)}` : ''}`;
  });

  protected readonly openIt = () => this.openDialog()({ element: confirmDialogName, entry: 'ConfirmDialog' }, { question: 'Sign it?' });
  protected readonly claim = () => this.userTask().claim();
  protected readonly askUnknown = () => this.request()('cockpit.somethingElse');

  protected async attempt(what: () => Promise<unknown>): Promise<void> {
    try {
      this.outcome.set(`done ${await what()}`);
    } catch (error) {
      this.outcome.set((error as Error).message);
    }
  }
}
