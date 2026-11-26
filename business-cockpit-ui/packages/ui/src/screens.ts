// The screens of the cockpit and which of them are lists; no component is imported here, so any module may read it.
export type ScreenName = 'all-tasks' | 'my-tasks' | 'cases' | 'notifications';

export const screens: { name: ScreenName; path: string; isList: boolean }[] = [
  { name: 'all-tasks', path: '/tasks', isList: true },
  { name: 'my-tasks', path: '/my-tasks', isList: true },
  { name: 'cases', path: '/workflows', isList: true },
  { name: 'notifications', path: '/notifications', isList: false },
];
