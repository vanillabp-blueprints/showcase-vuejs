import { createApp, h } from 'vue';
import { DevShellApp } from '@acme/bc-dev-shell-vue';
import { componentsByName } from './module/componentsByName';
import { userTaskForm } from './module/userTaskForm';
import { workflowPage } from './module/workflowPage';

createApp({
  render: () => h(DevShellApp, { workflowModuleId: 'test-module', userTaskForm, workflowPage, components: componentsByName }),
}).mount('#app');
