import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { defineAngularElement } from '../angular-element';
import { names, PROCESS } from '../names';

@Component({
  selector: 'onboarding-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>Onboarding of {{ workflow()?.['details']?.employee ?? 'nobody' }}</p>`,
})
export class OnboardingPage {
  readonly workflow = input<Record<string, any>>();
}

defineAngularElement(names.workflow(PROCESS, 'page'), OnboardingPage, ['workflow']);
