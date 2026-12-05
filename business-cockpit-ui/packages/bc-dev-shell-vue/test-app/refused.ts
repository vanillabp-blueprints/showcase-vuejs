import { createApp, h } from 'vue';
import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import ResetPage from './module/ResetPage.vue';

// The same id twice, and an id that is no short name: the dev shell stops with a note.
const devShellPages = [
  { id: 'reset-data', title: { en: 'Reset' }, component: ResetPage },
  { id: 'reset-data', title: { en: 'Reset again' }, component: ResetPage },
  { id: 'Not A Name', title: { en: 'Wrong' }, component: ResetPage },
];

createApp({
  render: () => h(DevShellApp, { workflowModuleId: 'test-module', components: {}, devShellPages }),
}).use(devShellVuetify).mount('#app');
