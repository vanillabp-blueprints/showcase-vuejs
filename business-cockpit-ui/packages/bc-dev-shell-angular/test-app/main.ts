import '@acme/bc-theme/src/tokens.css';
import { startDevShell } from '@acme/bc-dev-shell-angular';
import { componentsByName } from './module/componentsByName';
import { devShellPages } from './module/dev-shell-pages';
import { userTaskListColumns, workflowListColumns } from '../../bc-dev-shell-vue/test-app/module/columns';
import { userTaskForm } from '../../bc-dev-shell-vue/test-app/module/userTaskForm';
import { header } from '../../bc-dev-shell-vue/test-app/module/header';
import { workflowPage } from '../../bc-dev-shell-vue/test-app/module/workflowPage';

startDevShell(document.getElementById('app')!, { workflowModuleId: 'test-module', userTaskForm, workflowPage, header, userTaskListColumns, workflowListColumns, devShellPages, components: componentsByName });
