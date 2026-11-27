import type { Component } from 'vue';
import { ACTIONS, ERROR_CODES, type BcElementRef, type GuiApiData } from '@acme/bc-module-kit';
import { propertiesOfPart, type Actions, type BcNotification, type UnknownActionHandler } from '@acme/bc-module-host';
import { loadUserTask, loadUserTasksOfWorkflow } from './devShellClients.js';
import { createPartElement } from './hostElements.js';
import { overlays, showToast } from './overlays.js';
import { addressOf } from './shellAddress.js';

/** What the dev shell answers to the requests of a part. */
export interface ShellActions {
  byName: Actions;
  /** The answer to every other action: a refusal which names it. */
  whenUnknown: UnknownActionHandler;
}

export interface ShellContext {
  workflowModuleId: string;
  /** The components of the module by web component name. */
  components: Record<string, Component>;
  language: () => string;
  /** The user chosen in the simulator; `undefined` when nobody is chosen. */
  currentUser: () => GuiApiData | undefined;
  /** What the areas of the page ask of each other, like `page.sendTo`. */
  pageActions: Actions;
  /** Goes to a page of the dev shell. */
  goTo: (path: string) => void;
}

const text = (value: unknown): string => String(value);

const refusalOf = (action: string) => ({ code: ERROR_CODES.UNKNOWN_ACTION, message: `The dev shell does not do the action "${action}".` });

// The simulator does not claim or assign, so the developer is told and the part goes on, as after an answered request.
const actionsWithoutAnswer = [ACTIONS.USER_TASK_CLAIM, ACTIONS.USER_TASK_UNCLAIM, ACTIONS.USER_TASK_ASSIGN, ACTIONS.USER_TASK_UNASSIGN];

export function createShellActions(context: ShellContext): ShellActions {
  const tell = (notification: BcNotification) => showToast(notification);

  const closeDialog = (result: unknown) => {
    const open = overlays.dialog;
    if (!open) return;
    open.close(result);
    // The answer goes out first; the web component leaves the page in a later task.
    setTimeout(() => {
      open.element.remove();
      if (overlays.dialog === open) overlays.dialog = undefined;
    });
  };

  // The request is answered when the dialog closes, not when it opens.
  const openDialog = async ({ element, entry }: BcElementRef, data: unknown) => {
    const component = context.components[text(element)];
    if (component === undefined) throw { code: ERROR_CODES.FAILED, message: `No component was handed over for the dialog "${text(element)}" of the entry ${entry}.` };
    let close: (result: unknown) => void = () => {};
    const closed = new Promise<unknown>((resolve) => (close = resolve));
    const properties = propertiesOfPart('dialog', { workflowModule: { id: context.workflowModuleId }, language: context.language(), currentUser: context.currentUser(), data });
    const dialog = createPartElement(text(element), component, properties, actions);
    overlays.dialog = { element: dialog, close };
    return closed;
  };

  const byName: Actions = {
    ...context.pageActions,
    [ACTIONS.USER_TASK_OPEN]: ({ userTaskId }) => context.goTo(addressOf('tasks', text(userTaskId))),
    [ACTIONS.USER_TASK_NAVIGATE_TO_WORKFLOW]: async ({ userTaskId }) => {
      const { workflowId } = await loadUserTask(text(userTaskId));
      context.goTo(addressOf('workflows', text(workflowId)));
    },
    [ACTIONS.WORKFLOW_NAVIGATE_TO_WORKFLOW]: ({ workflowId }) => context.goTo(addressOf('workflows', text(workflowId))),
    [ACTIONS.WORKFLOW_GET_USER_TASKS]: ({ workflowId, activeOnly, limitListAccordingToCurrentUsersPermissions }) =>
      loadUserTasksOfWorkflow(text(workflowId), activeOnly === true, limitListAccordingToCurrentUsersPermissions !== false),
    [ACTIONS.COCKPIT_SHOW_NOTIFICATION]: (notification) => tell(notification as unknown as BcNotification),
    [ACTIONS.COCKPIT_OPEN_DIALOG]: ({ element, entry, data }) => openDialog({ element, entry } as BcElementRef, data),
    [ACTIONS.COCKPIT_CLOSE_DIALOG]: ({ result }) => closeDialog(result),
    ...Object.fromEntries(actionsWithoutAnswer.map((action) => [action, () => tell({ level: 'info', text: `The simulator does not answer "${action}".` })])),
  };

  const whenUnknown: UnknownActionHandler = (action) => {
    const refusal = refusalOf(action);
    tell({ level: 'warning', text: refusal.message });
    throw refusal;
  };

  const actions: ShellActions = { byName, whenUnknown };
  return actions;
}
