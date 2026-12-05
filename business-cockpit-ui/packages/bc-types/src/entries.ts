/**
 * Which entries a module may offer, and which function each of them exports. The first four are
 * the common ground of all cockpits. Beyond them every organisation picks its own, such as the
 * Header entry or the page areas body, information and actions, and this library is where
 * those choices live.
 *
 * @module @acme/bc-types/entries
 */

/** The columns of the task lists. The entry exports `userTaskListColumns`. */
export const USER_TASK_LIST = 'UserTaskList';

/** The columns of the case list. The entry exports `workflowListColumns`. */
export const WORKFLOW_LIST = 'WorkflowList';

/** The page of a user task. The entry exports `userTaskForm`. */
export const USER_TASK_FORM = 'UserTaskForm';

/** The page of a case. The entry exports `workflowPage`. */
export const WORKFLOW_PAGE = 'WorkflowPage';

/** The buttons of the application header (Q-EXTENSION-POINTS). The entry exports `header`. */
export const HEADER = 'Header';

/**
 * Entry name to the name of the function that entry exports. It defines what a data entry is:
 * whatever exports a function is one, whatever exports none is a visual entry. Besides the
 * four common entries this cockpit has `Header`, the single extension point chosen in the
 * interview.
 */
export const EXPORT_NAMES = Object.freeze({
  [USER_TASK_LIST]: 'userTaskListColumns',
  [WORKFLOW_LIST]: 'workflowListColumns',
  [USER_TASK_FORM]: 'userTaskForm',
  [WORKFLOW_PAGE]: 'workflowPage',
  [HEADER]: 'header',
} as const);

/**
 * Entries that must stay free of any framework: exactly the keys of `EXPORT_NAMES`, in their
 * order. Never add one by hand, extend the map instead. `bc-check-entries` verifies size and
 * content of these. A module's own entries, such as `Pages`, are announced to the check with
 * its option `--data-entry`.
 */
type DataEntry = keyof typeof EXPORT_NAMES;
export const DATA_ENTRIES = Object.freeze(Object.keys(EXPORT_NAMES)) as readonly DataEntry[];

/**
 * Name of the area whose single web component renders an entire page. All cockpits support it,
 * and one without areas of its own renders just this component.
 */
export const AREA_ALL = 'all';
