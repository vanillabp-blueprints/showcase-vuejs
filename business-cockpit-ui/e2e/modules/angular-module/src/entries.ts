// The entry point of `ng build`. The cockpit never loads this file: the Angular CLI writes every
// module imported below as a file of its own, and bc-manifest.json names those files.
export const entries = {
  UserTaskList: () => import('./data/user-task-list'),
  WorkflowList: () => import('./data/workflow-list'),
  UserTaskForm: () => import('./data/user-task-form'),
  WorkflowPage: () => import('./data/workflow-page'),
  WelcomeForm: () => import('./parts/welcome-form'),
  OnboardingPage: () => import('./parts/onboarding-page'),
};
