import { ChangeDetectionStrategy, Component, effect, ElementRef, viewChild } from '@angular/core';
import { dialog, dismissToast, toasts } from './overlays.js';

/** The toasts and the modal dialog of the dev shell. The native modal dialog takes the clicks away from the page below it. */
@Component({
  selector: 'dev-shell-overlays',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (dialog()) {
      <dialog #place class="dev-shell-dialog" data-testid="part-dialog" (cancel)="$event.preventDefault()"></dialog>
    }
    <div class="toasts" data-testid="toasts">
      @for (toast of toasts(); track toast.id) {
        <div class="dev-shell-toast" role="status" [attr.data-level]="toast.level" [attr.data-testid]="'toast-' + toast.level" (click)="dismiss(toast.id)">{{ toast.text }}</div>
      }
    </div>
  `,
})
export class DevShellOverlays {
  protected readonly dialog = dialog;
  protected readonly toasts = toasts;
  protected readonly dismiss = dismissToast;
  private readonly place = viewChild<ElementRef<HTMLDialogElement>>('place');

  constructor() {
    // The web component belongs to the dialog while it is open.
    effect((onCleanup) => {
      const place = this.place()?.nativeElement;
      const opened = dialog();
      if (!place || !opened) return;
      place.append(opened.element);
      place.showModal();
      onCleanup(() => place.close());
    });
  }
}
