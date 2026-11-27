import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import { createApp, h } from 'vue';
import { header } from '@data/header';
import { workflowListColumns } from '@data/workflow-list';
import { START_FORM_ELEMENTS, WORKFLOW_MODULE_ID } from '@loan-approval';
import { STYLE } from '@shared';
import RequestLoanButton from '@start-form/RequestLoanButton.vue';
import RequestLoanForm from '@start-form/RequestLoanForm.vue';
import { devShellPages } from './devShellPages';

// The same data entries and components which the cockpit loads as a built module, here from their
// source files. So the dev server swaps them while somebody types, and both show the same parts.
// The dev shell keeps this list of names and components for itself: no visual entry imports it.
const components = {
  [START_FORM_ELEMENTS.button]: RequestLoanButton,
  [START_FORM_ELEMENTS.form]: RequestLoanForm,
};

createApp({
  render: () =>
    h(DevShellApp, {
      workflowModuleId: WORKFLOW_MODULE_ID,
      components,
      header,
      style: STYLE,
      workflowListColumns,
      devShellPages,
    }),
}).use(devShellVuetify).mount('#app');
