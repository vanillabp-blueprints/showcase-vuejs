import { createRouter, createWebHistory } from 'vue-router';
import ScreenPlaceholder from './ScreenPlaceholder.vue';
import TaskList from './TaskList.vue';
import TaskPage from './TaskPage.vue';

export type ScreenName = 'all-tasks' | 'my-tasks' | 'cases' | 'notifications';

export const screens: { name: ScreenName; path: string; isList: boolean }[] = [
  { name: 'all-tasks', path: '/tasks', isList: true },
  { name: 'my-tasks', path: '/my-tasks', isList: true },
  { name: 'cases', path: '/workflows', isList: true },
  { name: 'notifications', path: '/notifications', isList: false },
];

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { name: 'all-tasks', path: '/tasks', component: TaskList, props: { screen: 'all-tasks' } },
    { name: 'my-tasks', path: '/my-tasks', component: TaskList, props: { screen: 'my-tasks' } },
    { name: 'task', path: '/tasks/:id', component: TaskPage, props: true },
    ...screens
      .filter(({ name }) => name !== 'all-tasks' && name !== 'my-tasks')
      .map(({ name, path }) => ({ name, path, component: ScreenPlaceholder })),
    // Every other address, for example the start page, shows the frame only.
    { path: '/:rest(.*)*', component: ScreenPlaceholder },
  ],
});
