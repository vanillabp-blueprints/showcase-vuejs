import { createRouter, createWebHistory } from 'vue-router';
import ScreenPlaceholder from './ScreenPlaceholder.vue';
import TaskList from './TaskList.vue';
import TaskPage from './TaskPage.vue';
import WorkflowPage from './WorkflowPage.vue';
import { screens, type ScreenName } from './screens';

export { screens };
export type { ScreenName };

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { name: 'all-tasks', path: '/tasks', component: TaskList, props: { screen: 'all-tasks' } },
    { name: 'my-tasks', path: '/my-tasks', component: TaskList, props: { screen: 'my-tasks' } },
    { name: 'cases', path: '/workflows', component: TaskList, props: { screen: 'cases' } },
    { name: 'task', path: '/tasks/:id', component: TaskPage, props: true },
    { name: 'workflow', path: '/workflows/:id', component: WorkflowPage, props: true },
    ...screens
      .filter(({ name }) => name !== 'all-tasks' && name !== 'my-tasks' && name !== 'cases')
      .map(({ name, path }) => ({ name, path, component: ScreenPlaceholder })),
    // Every other address, for example the start page, shows the frame only.
    { path: '/:rest(.*)*', component: ScreenPlaceholder },
  ],
});
