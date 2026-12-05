import '@acme/bc-theme/src/tokens.css';
import { createRoot } from 'react-dom/client';
import { DevShellApp, type PartComponent } from '@acme/bc-dev-shell-react';
import { userTaskForm } from '../../modules/react-module/src/data/user-task-form.js';
import { workflowPage } from '../../modules/react-module/src/data/workflow-page.js';
import { AssessRiskActions, AssessRiskBody, AssessRiskInformation, AssessRiskPage, RidePage } from '../../modules/react-module/src/components.jsx';
import { MODULE_ID, names, PROCESS, TASK } from '../../modules/react-module/src/names.js';
import { partStyle } from '../../modules/react-module/src/part-style.js';

// The same sources the cockpit loads as a built module, so both show the same parts.
const components: Record<string, PartComponent> = {
  [names.userTask(PROCESS, TASK, 'form')]: AssessRiskBody,
  [names.userTask(PROCESS, TASK, 'information')]: AssessRiskInformation,
  [names.userTask(PROCESS, TASK, 'actions')]: AssessRiskActions,
  [names.userTask(PROCESS, TASK, 'page')]: AssessRiskPage,
  [names.workflow(PROCESS, 'page')]: RidePage,
};

createRoot(document.getElementById('app')!).render(
  <DevShellApp workflowModuleId={MODULE_ID} userTaskForm={userTaskForm} workflowPage={workflowPage} components={components} style={partStyle} />,
);
