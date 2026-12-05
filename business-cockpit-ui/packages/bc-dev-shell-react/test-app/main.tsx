import '@acme/bc-theme/src/tokens.css';
import { createRoot } from 'react-dom/client';
import { DevShellApp } from '@acme/bc-dev-shell-react';
import { componentsByName } from './module/componentsByName';
import { devShellPages } from './module/devShellPages';
import { userTaskListColumns, workflowListColumns } from '../../bc-dev-shell-vue/test-app/module/columns';
import { userTaskForm } from '../../bc-dev-shell-vue/test-app/module/userTaskForm';
import { header } from '../../bc-dev-shell-vue/test-app/module/header';
import { workflowPage } from '../../bc-dev-shell-vue/test-app/module/workflowPage';

createRoot(document.getElementById('app')!).render(
  <DevShellApp workflowModuleId="test-module" userTaskForm={userTaskForm} workflowPage={workflowPage} header={header} userTaskListColumns={userTaskListColumns} workflowListColumns={workflowListColumns} devShellPages={devShellPages} components={componentsByName} />,
);
