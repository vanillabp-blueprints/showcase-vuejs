import { defineAngularElement } from '../angular-element';
import { OnboardingPage } from '../components/onboarding-page';
import { names, PROCESS } from '../names';

defineAngularElement(names.workflow(PROCESS, 'page'), OnboardingPage, ['workflow']);
