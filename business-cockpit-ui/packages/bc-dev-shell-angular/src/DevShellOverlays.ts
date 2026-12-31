import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogContent } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { dialog, dismissToast, toasts } from './overlays.js';

/** The content of the one snack bar. Material shows one at a time, so it holds every toast there is. */
@Component({
  selector: 'dev-shell-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (toast of toasts(); track toast.id) {
      <div class="dev-shell-toast" role="status" [attr.data-level]="toast.level" [attr.data-testid]="'toast-' + toast.level" (click)="dismiss(toast.id)">{{ toast.text }}</div>
    }
  `,
})
export class DevShellToasts {
  protected readonly toasts = toasts;
  protected readonly dismiss = dismissToast;
}

/** The content of the dialog: the web component of the part belongs to it while it is open. */
@Component({
  selector: 'dev-shell-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogContent],
  template: '<mat-dialog-content #place data-testid="part-dialog" />',
})
export class DevShellDialog {
  private readonly place = viewChild.required('place', { read: ElementRef<HTMLElement> });
  private readonly element = inject<HTMLElement>(MAT_DIALOG_DATA);

  constructor() {
    effect(() => this.place().nativeElement.append(this.element));
  }
}

/** Opens the toasts and the modal dialog of the dev shell, both with Angular Material. It draws nothing at its own place. */
@Component({ selector: 'dev-shell-overlays', changeDetection: ChangeDetectionStrategy.OnPush, template: '' })
export class DevShellOverlays {
  constructor() {
    const snackBar = inject(MatSnackBar);
    const dialogs = inject(MatDialog);

    let snackBarIsOpen = false;
    effect(() => {
      const hasToasts = toasts().length > 0;
      if (hasToasts === snackBarIsOpen) return;
      snackBarIsOpen = hasToasts;
      if (hasToasts) snackBar.openFromComponent(DevShellToasts, { panelClass: 'dev-shell-snack-bar' });
      else snackBar.dismiss();
    });

    effect((onCleanup) => {
      const opened = dialog();
      if (!opened) return;
      // Only the part closes its dialog, never the Escape key or a click beside it.
      const shown = dialogs.open(DevShellDialog, { data: opened.element, ariaModal: true, disableClose: true, width: '640px', maxWidth: '100%' });
      onCleanup(() => shown.close());
    });
  }
}
