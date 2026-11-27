import { ACTIONS, ERROR_CODES, type BcElementRef, type BcNotification, type GuiApiData } from '@acme/bc-module-kit';
import { propertiesOfPart } from '../partProperties.ts';
import type { Actions, UnknownActionHandler } from '../answer.ts';
import { addressOf } from './address.ts';

/** What the dev shell answers to the requests of a part. */
export interface ShellActions {
  byName: Actions;
  /** The answer to every other action: a refusal which names it. */
  whenUnknown: UnknownActionHandler;
}

/** The modal dialog a part asked for. */
export type OpenDialog = {
  element: HTMLElement;
  // Called with what the dialog closed with; the request of `cockpit.openDialog` answers with it.
  close: (result: unknown) => void;
};

/** What lies above the page, drawn by the framework of the shell: the toasts and the one modal dialog. */
export interface OverlayPort {
  showToast: (notification: BcNotification) => void;
  dialog: () => OpenDialog | undefined;
  setDialog: (dialog: OpenDialog | undefined) => void;
}

/** `Component` is the component type of the framework of the shell. */
export interface ShellContext<Component> {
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
  overlays: OverlayPort;
  /** Makes the web component `name` which draws `component`, and answers its requests with `actions`. */
  createPart: (name: string, component: Component, properties: Record<string, unknown>, actions: ShellActions) => HTMLElement;
  loadUserTask: (id: string) => Promise<{ workflowId?: unknown }>;
  loadUserTasksOfWorkflow: (workflowId: string, activeOnly: boolean, limitToPermissions: boolean) => Promise<unknown>;
}

const text = (value: unknown): string => String(value);

const refusalOf = (action: string) => ({ code: ERROR_CODES.UNKNOWN_ACTION, message: `The dev shell does not do the action "${action}".` });

// The simulator does not claim or assign, so the developer is told and the part goes on, as after an answered request.
const actionsWithoutAnswer = [ACTIONS.USER_TASK_CLAIM, ACTIONS.USER_TASK_UNCLAIM, ACTIONS.USER_TASK_ASSIGN, ACTIONS.USER_TASK_UNASSIGN];

export function createShellActions<Component>(context: ShellContext<Component>): ShellActions {
  const { overlays } = context;
  const tell = (notification: BcNotification) => overlays.showToast(notification);

  const closeDialog = (result: unknown) => {
    const open = overlays.dialog();
    if (!open) return;
    open.close(result);
    // The answer goes out first; the web component leaves the page in a later task.
    setTimeout(() => {
      open.element.remove();
      if (overlays.dialog() === open) overlays.setDialog(undefined);
    });
  };

  // The request is answered when the dialog closes, not when it opens.
  const openDialog = async ({ element, entry }: BcElementRef, data: unknown) => {
    const component = context.components[text(element)];
    if (component === undefined) throw { code: ERROR_CODES.FAILED, message: `No component was handed over for the dialog "${text(element)}" of the entry ${entry}.` };
    let close: (result: unknown) => void = () => {};
    const closed = new Promise<unknown>((resolve) => (close = resolve));
    const properties = propertiesOfPart('dialog', { workflowModule: { id: context.workflowModuleId }, language: context.language(), currentUser: context.currentUser(), data });
    const dialog = context.createPart(text(element), component, properties, actions);
    overlays.setDialog({ element: dialog, close });
    return closed;
  };

  const byName: Actions = {
    ...context.pageActions,
    [ACTIONS.USER_TASK_OPEN]: ({ userTaskId }) => context.goTo(addressOf('tasks', text(userTaskId))),
    [ACTIONS.USER_TASK_NAVIGATE_TO_WORKFLOW]: async ({ userTaskId }) => {
      const { workflowId } = await context.loadUserTask(text(userTaskId));
      context.goTo(addressOf('workflows', text(workflowId)));
    },
    [ACTIONS.WORKFLOW_NAVIGATE_TO_WORKFLOW]: ({ workflowId }) => context.goTo(addressOf('workflows', text(workflowId))),
    [ACTIONS.WORKFLOW_GET_USER_TASKS]: ({ workflowId, activeOnly, limitListAccordingToCurrentUsersPermissions }) =>
      context.loadUserTasksOfWorkflow(text(workflowId), activeOnly === true, limitListAccordingToCurrentUsersPermissions !== false),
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
