import '@acme/bc-theme/src/tokens.css';
import { startDevShell } from '@acme/bc-dev-shell-angular';
import { userTaskForm } from '../../modules/angular-module/src/data/user-task-form';
import { workflowPage } from '../../modules/angular-module/src/data/workflow-page';
import { OnboardingPage } from '../../modules/angular-module/src/components/onboarding-page';
import { WelcomeForm } from '../../modules/angular-module/src/components/welcome-form';
import { MODULE_ID, names, PROCESS, TASK } from '../../modules/angular-module/src/names';
import { partStyle } from '../../modules/angular-module/src/part-style';

// The same sources the cockpit loads as a built module, so both show the same parts.
const components = {
  ...Object.fromEntries(['page', 'form', 'information', 'actions'].map((area) => [names.userTask(PROCESS, TASK, area), WelcomeForm])),
  [names.workflow(PROCESS, 'page')]: OnboardingPage,
};

startDevShell(document.getElementById('app')!, { workflowModuleId: MODULE_ID, userTaskForm, workflowPage, components, style: partStyle });
