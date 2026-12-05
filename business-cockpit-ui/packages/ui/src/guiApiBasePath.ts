// The one place which names the path of the GUI API. A build or a test points the user interface
// somewhere else with the variable VITE_GUI_API_BASE_PATH, for example to the path of a simulator.
const pathOfTheCockpit = '/gui/api/v1';

export const guiApiBasePathOf = (environment: Pick<ImportMetaEnv, 'VITE_GUI_API_BASE_PATH'>): string =>
  environment.VITE_GUI_API_BASE_PATH || pathOfTheCockpit;

export const updateStreamUrlOf = (basePath: string): string => `${basePath}/updates`;
