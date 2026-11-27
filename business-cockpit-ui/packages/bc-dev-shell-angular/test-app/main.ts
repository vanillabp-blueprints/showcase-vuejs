import '@acme/bc-theme/src/tokens.css';
import { startDevShell } from '@acme/bc-dev-shell-angular';
import { componentsByName } from './module/componentsByName';
import { userTaskForm } from '../../bc-dev-shell-vue/test-app/module/userTaskForm';
import { header } from '../../bc-dev-shell-vue/test-app/module/header';
import { workflowPage } from '../../bc-dev-shell-vue/test-app/module/workflowPage';

startDevShell(document.getElementById('app')!, { workflowModuleId: 'test-module', userTaskForm, workflowPage, header, components: componentsByName });
