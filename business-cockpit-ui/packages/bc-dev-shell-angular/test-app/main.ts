import { startDevShell } from '@acme/bc-dev-shell-angular';
import { componentsByName } from './module/componentsByName';
import { devShellPages } from './module/dev-shell-pages';
import { refusedDevShellPages } from './refused';
import { userTaskListColumns, workflowListColumns } from '../../bc-dev-shell-vue/test-app/module/columns';
import { userTaskForm } from '../../bc-dev-shell-vue/test-app/module/userTaskForm';
import { header } from '../../bc-dev-shell-vue/test-app/module/header';
import { workflowPage } from '../../bc-dev-shell-vue/test-app/module/workflowPage';

const app = document.getElementById('app')!;

// The address /refused starts the dev shell with options it refuses (DS-025); every other address starts the dev shell of the test module.
if (location.pathname === '/refused') {
  startDevShell(app, { workflowModuleId: 'test-module', components: {}, devShellPages: refusedDevShellPages });
} else {
  startDevShell(app, { workflowModuleId: 'test-module', userTaskForm, workflowPage, header, userTaskListColumns, workflowListColumns, devShellPages, components: componentsByName });
}
