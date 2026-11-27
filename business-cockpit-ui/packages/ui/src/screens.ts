import type { Language } from './translation';

// The screens of the cockpit, their paths in every language and which of them are lists; no component is imported here, so any module may read it.
export type ScreenName = 'all-tasks' | 'my-tasks' | 'cases' | 'notifications' | 'task' | 'workflow';

export type Screen = { name: ScreenName; paths: Record<Language, string>; isList: boolean };

export const screens: Screen[] = [
  { name: 'all-tasks', paths: { en: '/tasks', de: '/aufgaben', fr: '/taches', es: '/tareas' }, isList: true },
  { name: 'my-tasks', paths: { en: '/my-tasks', de: '/meine-aufgaben', fr: '/mes-taches', es: '/mis-tareas' }, isList: true },
  { name: 'cases', paths: { en: '/workflows', de: '/vorgaenge', fr: '/dossiers', es: '/casos' }, isList: true },
  { name: 'notifications', paths: { en: '/notifications', de: '/benachrichtigungen', fr: '/notifications', es: '/notificaciones' }, isList: false },
  { name: 'task', paths: { en: '/tasks/:id', de: '/aufgabe/:id', fr: '/tache/:id', es: '/tarea/:id' }, isList: false },
  { name: 'workflow', paths: { en: '/workflows/:id', de: '/vorgang/:id', fr: '/dossier/:id', es: '/caso/:id' }, isList: false },
];

export const screenOf = (name: ScreenName): Screen => screens.find((screen) => screen.name === name)!;

// The paths of the other languages are aliases of the path of the first language; the same word in two languages is one path.
export const otherPathsOf = (name: ScreenName): string[] => {
  const { en, ...others } = screenOf(name).paths;
  return [...new Set(Object.values(others))].filter((path) => path !== en);
};
