// Nothing here defines a web component, so the dev shell can import the component.
import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'onboarding-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span>Onboarding open</span>`,
})
export class OnboardingHint {}
