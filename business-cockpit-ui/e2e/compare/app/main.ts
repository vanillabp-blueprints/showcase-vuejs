import { createApp, h } from 'vue';
import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import { userTaskForm } from '../../modules/vue-module/src/data/user-task-form.js';
import { workflowPage } from '../../modules/vue-module/src/data/workflow-page.js';
import { MODULE_ID, names, PROCESS, REVIEW_TASK, TASK } from '../../modules/vue-module/src/names.js';
import { partStyle } from '../../modules/vue-module/src/part-style.js';
import ApproveLoanForm from '../../modules/vue-module/src/parts/ApproveLoanForm.vue';
import LoanPage from '../../modules/vue-module/src/parts/LoanPage.vue';
import ReviewForm from '../../modules/vue-module/src/parts/ReviewForm.vue';

// The same sources the cockpit loads as a built module, so both show the same parts.
const components = {
  [names.userTask(PROCESS, TASK, 'page')]: ApproveLoanForm,
  ...Object.fromEntries(['body', 'information', 'actions'].map((area) => [names.userTask(PROCESS, REVIEW_TASK, area), ReviewForm])),
  ...Object.fromEntries(['page', 'body', 'information', 'actions'].map((area) => [names.workflow(PROCESS, area), LoanPage])),
};

createApp({
  render: () => h(DevShellApp, { workflowModuleId: MODULE_ID, userTaskForm, workflowPage, components, style: partStyle }),
}).use(devShellVuetify).mount('#app');
