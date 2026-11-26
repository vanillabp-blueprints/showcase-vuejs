import { ChangeDetectionStrategy, Component } from '@angular/core';
import { defineAngularElement } from '../angular-element';
import { names } from '../names';

@Component({
  selector: 'onboarding-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span>Onboarding open</span>`,
})
export class OnboardingHint {}

defineAngularElement(names.custom('onboarding-hint'), OnboardingHint, []);
