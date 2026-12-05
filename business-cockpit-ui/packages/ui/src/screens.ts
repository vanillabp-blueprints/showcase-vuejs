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

// A mail sent before the backend named the paths of the interview carries the path of the library.
const pathsOfOlderMails: Partial<Record<ScreenName, string[]>> = { task: ['/task/:id'] };

// The paths of the other languages are routes of their own; the same word in two languages is one path.
export const otherPathsOf = (name: ScreenName): string[] => {
  const { en, ...others } = screenOf(name).paths;
  return [...new Set([...Object.values(others), ...(pathsOfOlderMails[name] ?? [])])].filter((path) => path !== en);
};
