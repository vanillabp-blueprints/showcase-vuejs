import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { defineAngularElement } from '../angular-element';
import { names, PROCESS, TASK } from '../names';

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

for (const part of ['page', 'form', 'information', 'actions']) {
  defineAngularElement(names.userTask(PROCESS, TASK, part), WelcomeForm, ['area', 'userTask', 'showNotification']);
}
