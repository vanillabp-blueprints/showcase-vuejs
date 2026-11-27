import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'header-button',
  template: `<button data-testid="header-button" (click)="showNotification()({ level: 'info', text: 'Header button clicked' })">Hello {{ currentUser()?.id ?? 'nobody' }}</button>`,
})
export class HeaderButton {
  readonly currentUser = input<{ id: string }>();
  readonly showNotification = input.required<BcElementProps['showNotification']>();
}
