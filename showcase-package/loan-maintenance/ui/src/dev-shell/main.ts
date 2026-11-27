import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import { createApp, h } from 'vue';
import { devShellPages } from './devShellPages';

// The parts of the module come with the stories which bring tasks, cases and header buttons: the
// dev shell shows the pages below, and every part later by the names of its web components.
createApp({
  render: () => h(DevShellApp, { workflowModuleId: 'loan-maintenance', components: {}, devShellPages }),
}).use(devShellVuetify).mount('#app');
