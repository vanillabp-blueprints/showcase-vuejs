// Nothing here defines a web component, so the dev shell can import the component.
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

type Notify = (notification: { level: 'success'; text: string }) => Promise<void>;

@Component({
  selector: 'welcome-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (area()) {
      @case ('information') { <p>Employee: {{ userTask()?.['details']?.employee }}</p> }
      @case ('actions') { <button type="button" (click)="welcome()">Welcome</button> }
      @case ('body') { <form aria-label="Welcome"><label>Greeting <input value="Welcome aboard" /></label></form> }
      @default {
        <form aria-label="Welcome"><label>Greeting <input value="Welcome aboard" /></label></form>
        <button type="button" (click)="welcome()">Welcome</button>
      }
    }
  `,
})
export class WelcomeForm {
  readonly area = input<string>();
  readonly userTask = input<Record<string, any>>();
  readonly showNotification = input<Notify>();

  welcome() {
    this.showNotification()?.({ level: 'success', text: 'Welcome said' });
  }
}
