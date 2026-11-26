import { ref } from 'vue';

export type Language = 'en' | 'de' | 'fr' | 'es';

export const languages: { code: Language; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
];

type Texts = {
  myTasks: string;
  allTasks: string;
  cases: string;
  notifications: string;
  language: string;
  logout: string;
  openMenu: string;
  lists: string;
};

// The one word for a business case is the answer to the interview: Case, Vorgang, Dossier, Caso.
const textsOf: Record<Language, Texts> = {
  en: {
    myTasks: 'My tasks', allTasks: 'All tasks', cases: 'Cases', notifications: 'Notifications',
    language: 'Language', logout: 'Log out', openMenu: 'Menu', lists: 'Lists',
  },
  de: {
    myTasks: 'Meine Aufgaben', allTasks: 'Alle Aufgaben', cases: 'Vorgänge', notifications: 'Benachrichtigungen',
    language: 'Sprache', logout: 'Abmelden', openMenu: 'Menü', lists: 'Listen',
  },
  fr: {
    myTasks: 'Mes tâches', allTasks: 'Toutes les tâches', cases: 'Dossiers', notifications: 'Notifications',
    language: 'Langue', logout: 'Se déconnecter', openMenu: 'Menu', lists: 'Listes',
  },
  es: {
    myTasks: 'Mis tareas', allTasks: 'Todas las tareas', cases: 'Casos', notifications: 'Notificaciones',
    language: 'Idioma', logout: 'Cerrar sesión', openMenu: 'Menú', lists: 'Listas',
  },
};

export const language = ref<Language>('en');

export const texts = (): Texts => textsOf[language.value];
