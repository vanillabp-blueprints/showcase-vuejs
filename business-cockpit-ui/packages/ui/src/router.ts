import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import NotificationSettings from './NotificationSettings.vue';
import ScreenPlaceholder from './ScreenPlaceholder.vue';
import TaskList from './TaskList.vue';
import TaskPage from './TaskPage.vue';
import WorkflowPage from './WorkflowPage.vue';
import { otherPathsOf, screens, type ScreenName } from './screens';

export { screens };
export type { ScreenName };

type ScreenRoute = RouteRecordRaw & { meta: { screen: ScreenName } };

const routesInEnglish: ScreenRoute[] = [
  { name: 'all-tasks', path: '/tasks', component: TaskList, props: { screen: 'all-tasks' }, meta: { screen: 'all-tasks' } },
  { name: 'my-tasks', path: '/my-tasks', component: TaskList, props: { screen: 'my-tasks' }, meta: { screen: 'my-tasks' } },
  { name: 'cases', path: '/workflows', component: TaskList, props: { screen: 'cases' }, meta: { screen: 'cases' } },
  { name: 'task', path: '/tasks/:id', component: TaskPage, props: true, meta: { screen: 'task' } },
  { name: 'workflow', path: '/workflows/:id', component: WorkflowPage, props: true, meta: { screen: 'workflow' } },
  { name: 'notifications', path: '/notifications', component: NotificationSettings, meta: { screen: 'notifications' } },
];

// A path of another language is a route of its own: the router takes an alias for the same location, and then
// it would refuse to replace the address of the alias with the path of the viewer's language.
const routesInOtherLanguages = routesInEnglish.flatMap((route) =>
  otherPathsOf(route.meta.screen).map((path): ScreenRoute => ({ ...route, name: undefined, path })));

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    ...routesInEnglish,
    ...routesInOtherLanguages,
    // Every other address, for example the start page, shows the frame only.
    { path: '/:rest(.*)*', component: ScreenPlaceholder },
  ],
});
