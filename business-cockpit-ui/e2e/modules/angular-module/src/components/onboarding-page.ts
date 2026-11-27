// Nothing here defines a web component, so the dev shell can import the component.
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'onboarding-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>Onboarding of {{ workflow()?.['details']?.employee ?? 'nobody' }}</p>`,
})
export class OnboardingPage {
  readonly workflow = input<Record<string, any>>();
}
