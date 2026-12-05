import { createApp, h } from 'vue';
import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import { devShellPages } from './module/devShellPages';
import { componentsByName } from './module/componentsByName';
import { userTaskListColumns, workflowListColumns } from './module/columns';
import { header } from './module/header';
import { userTaskForm } from './module/userTaskForm';
import { workflowPage } from './module/workflowPage';

createApp({
  render: () => h(DevShellApp, { workflowModuleId: 'test-module', userTaskForm, workflowPage, header, userTaskListColumns, workflowListColumns, devShellPages, components: componentsByName }),
}).use(devShellVuetify).mount('#app');
