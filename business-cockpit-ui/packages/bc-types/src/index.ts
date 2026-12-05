export * from './generated/official-gui-api/index.js';
export * from './theme-tokens.js';
export * from './entries.js';

/** The parts are ES modules named in bc-manifest.json; the cockpit loads them with import(). */
export const UI_URI_TYPE_ES_MODULES = 'ES_MODULES';
/** The module has pages of its own; the cockpit opens them in a tab of its own. */
export const UI_URI_TYPE_EXTERNAL = 'EXTERNAL';
