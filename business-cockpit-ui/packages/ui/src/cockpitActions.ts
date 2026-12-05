import type { Actions, BcElementRef, BcNotification } from '@acme/bc-module-host';
import { OfficialTasklistApi, OfficialWorkflowlistApi } from './generated/official-gui-api';
import { overlays, showToast } from './cockpitOverlays';
import { router } from './router';
import { addressOf } from './addresses';

const text = (value: unknown): string => String(value);

// The server answers the four claim and assign actions without the changed user task.
const claimActions = (): Actions => ({
  'userTask.claim': async ({ userTaskId }) => {
    await new OfficialTasklistApi().claimTask({ userTaskId: text(userTaskId) });
  },
  'userTask.unclaim': async ({ userTaskId }) => {
    await new OfficialTasklistApi().claimTask({ userTaskId: text(userTaskId), unclaim: true });
  },
  'userTask.assign': async ({ userTaskId, userId }) => {
    await new OfficialTasklistApi().assignTask({ userTaskId: text(userTaskId), userId: text(userId) });
  },
  'userTask.unassign': async ({ userTaskId, userId }) => {
    await new OfficialTasklistApi().assignTask({ userTaskId: text(userTaskId), userId: text(userId), unassign: true });
  },
});

const navigationActions = (): Actions => ({
  'userTask.open': async ({ userTaskId }) => {
    await router.push(addressOf('task', text(userTaskId)));
  },
  'userTask.navigateToWorkflow': async ({ userTaskId }) => {
    const { workflowId } = await new OfficialTasklistApi().getUserTask({ userTaskId: text(userTaskId) });
    await router.push(addressOf('workflow', text(workflowId)));
  },
  'workflow.navigateToWorkflow': async ({ workflowId }) => {
    await router.push(addressOf('workflow', text(workflowId)));
  },
  'workflow.getUserTasks': ({ workflowId, activeOnly, limitListAccordingToCurrentUsersPermissions }) =>
    new OfficialWorkflowlistApi().getUserTasksOfWorkflow({
      workflowId: text(workflowId),
      llatcup: limitListAccordingToCurrentUsersPermissions !== false,
      userTasksRequest: { mode: activeOnly ? 'OpenTasksWithFollowUp' : 'All' },
    }),
});

// What the part which asked has to know to open a dialog of its own module.
export type OpenedDialog = { element: HTMLElement; stopAnswering: () => void };
export type DialogOpener = (asker: HTMLElement, dialog: BcElementRef, data: unknown) => Promise<OpenedDialog>;

const overlayActions = (openDialogOf: DialogOpener): Actions => ({
  'cockpit.showNotification': (notification) => showToast(notification as unknown as BcNotification),
  'cockpit.openDialog': async ({ element, entry, data }, asker) => {
    // The request is answered when the dialog closes, not when it opens.
    let close: (result: unknown) => void = () => {};
    const closed = new Promise<unknown>((resolve) => (close = resolve));
    const { element: dialog, stopAnswering } = await openDialogOf(asker, { element, entry } as BcElementRef, data);
    overlays.dialog = { element: dialog, close, stopAnswering };
    return closed;
  },
  'cockpit.closeDialog': ({ result }) => {
    const open = overlays.dialog;
    if (!open) return;
    open.close(result);
    // The answer goes out first; the web component leaves the page in a later task.
    setTimeout(() => {
      open.element.remove();
      open.stopAnswering();
      if (overlays.dialog === open) overlays.dialog = undefined;
    });
  },
});

// The actions a part of a module may ask for; every other action is answered with UNKNOWN_ACTION.
export const createCockpitActions = (openDialogOf: DialogOpener): Actions => ({
  ...claimActions(),
  ...navigationActions(),
  ...overlayActions(openDialogOf),
});
