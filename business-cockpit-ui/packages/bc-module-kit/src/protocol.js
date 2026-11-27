/**
 * How a part of a workflow module talks to the cockpit around it.
 *
 * The part never calls the cockpit directly. It fires a `bc-request` event on its own web
 * component, and the cockpit replies by firing `bc-response` on that same element. Every request
 * carries an id, so replies of different requests cannot be mixed up. The functions in this file
 * wrap that exchange into promises.
 *
 * @module @acme/bc-module-kit/protocol
 */

export const REQUEST_EVENT = 'bc-request';
export const RESPONSE_EVENT = 'bc-response';
/** Fired by the cockpit on the element of an area when another area sent a message to it. */
export const MESSAGE_EVENT = 'bc-message';

/** Names of the actions each cockpit understands. */
export const ACTIONS = Object.freeze({
  USER_TASK_OPEN: 'userTask.open',
  USER_TASK_NAVIGATE_TO_WORKFLOW: 'userTask.navigateToWorkflow',
  USER_TASK_CLAIM: 'userTask.claim',
  USER_TASK_UNCLAIM: 'userTask.unclaim',
  USER_TASK_ASSIGN: 'userTask.assign',
  USER_TASK_UNASSIGN: 'userTask.unassign',
  WORKFLOW_NAVIGATE_TO_WORKFLOW: 'workflow.navigateToWorkflow',
  WORKFLOW_GET_USER_TASKS: 'workflow.getUserTasks',
  PAGE_SEND_TO: 'page.sendTo',
  PAGE_SUBSCRIBE: 'page.subscribe',
  PAGE_UNSUBSCRIBE: 'page.unsubscribe',
  COCKPIT_SHOW_NOTIFICATION: 'cockpit.showNotification',
  COCKPIT_OPEN_DIALOG: 'cockpit.openDialog',
  COCKPIT_CLOSE_DIALOG: 'cockpit.closeDialog',
});

/**
 * Why a request failed. The cockpit reports UNKNOWN_ACTION, REFUSED, FAILED and NO_TARGET;
 * TIMEOUT and DISCONNECTED arise on the side of the part.
 */
export const ERROR_CODES = Object.freeze({
  UNKNOWN_ACTION: 'UNKNOWN_ACTION',
  REFUSED: 'REFUSED',
  FAILED: 'FAILED',
  NO_TARGET: 'NO_TARGET',
  TIMEOUT: 'TIMEOUT',
  DISCONNECTED: 'DISCONNECTED',
});

/** Milliseconds a request may wait for its reply unless the caller says otherwise. */
export const DEFAULT_TIMEOUT_MS = 30_000;

/** A dialog stays open as long as the user likes, so asking for one never times out. */
export const ACTIONS_WITHOUT_TIMEOUT = Object.freeze([
  ACTIONS.COCKPIT_OPEN_DIALOG,
]);

/** The failure of one request: the cockpit said no, or nothing came back. */
export class BcRequestError extends Error {
  /** @param {{ code: string, message?: string, status?: number, action: string }} details */
  constructor({ code, message, status, action }) {
    super(message || `Request "${action}" failed with ${code}`);
    this.name = 'BcRequestError';
    this.code = code;
    this.status = status;
    this.action = action;
  }
}

/**
 * For each element, the rejecters of the requests still waiting. Used to fail them all at once
 * when the element goes away.
 * @type {WeakMap<EventTarget, Set<(error: BcRequestError) => void>>}
 */
const waiting = new WeakMap();

let sequence = 0;

/** Request ids need not be secret, only different. `randomUUID` is missing outside secure contexts. */
const nextRequestId = () => {
  const { crypto } = globalThis;
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  sequence += 1;
  return `${Date.now().toString(36)}-${sequence}-${Math.random().toString(36).slice(2)}`;
};

/**
 * Sends one request to the cockpit and resolves with the `result` of its reply.
 *
 * @param {EventTarget} element the web component of the part
 * @param {string} action for example `userTask.claim`
 * @param {Record<string, unknown>} [args]
 * @param {number} [timeoutMs] 0 means no limit; the default is 30 seconds, except for opening a dialog
 * @returns {Promise<unknown>}
 */
export function requestFromCockpit(element, action, args = {}, timeoutMs) {
  const requestId = nextRequestId();
  const waitMs = timeoutMs ?? (ACTIONS_WITHOUT_TIMEOUT.includes(action) ? 0 : DEFAULT_TIMEOUT_MS);

  return new Promise((resolve, reject) => {
    let timer;
    if (!waiting.has(element)) waiting.set(element, new Set());
    const rejecters = /** @type {Set<(error: BcRequestError) => void>} */ (waiting.get(element));

    const settle = () => {
      clearTimeout(timer);
      element.removeEventListener(RESPONSE_EVENT, listener);
      rejecters.delete(abandon);
    };
    const abandon = (/** @type {BcRequestError} */ error) => {
      settle();
      reject(error);
    };
    const listener = (/** @type {CustomEvent} */ event) => {
      const reply = event.detail;
      if (reply?.requestId !== requestId) return;
      settle();
      if (reply.ok) {
        resolve(reply.result);
        return;
      }
      const { code = ERROR_CODES.FAILED, message, status } = reply.error ?? {};
      reject(new BcRequestError({ code, message, status, action }));
    };

    rejecters.add(abandon);
    element.addEventListener(RESPONSE_EVENT, listener);
    if (waitMs > 0) {
      timer = setTimeout(
        () => abandon(new BcRequestError({ code: ERROR_CODES.TIMEOUT, message: `"${action}" got no reply in ${waitMs} ms`, action })),
        waitMs,
      );
    }
    element.dispatchEvent(new CustomEvent(REQUEST_EVENT, { bubbles: false, composed: false, detail: { requestId, action, args } }));
  });
}

/**
 * Fails every request of the element that still waits, with DISCONNECTED. Call it from
 * `disconnectedCallback`; `defineBcElement` does so already.
 *
 * @param {EventTarget} element
 */
export function rejectOpenRequests(element) {
  for (const abandon of [...(waiting.get(element) ?? [])]) {
    abandon(new BcRequestError({ code: ERROR_CODES.DISCONNECTED, message: 'The element was removed before the reply arrived', action: '' }));
  }
}

/**
 * Sends a message to the web component of another area on the same page.
 *
 * @param {EventTarget} element
 * @param {string} target the name of the area, for example `actions`
 * @param {unknown} message anything `structuredClone` can copy
 * @returns {Promise<void>}
 */
export function sendTo(element, target, message) {
  const done = requestFromCockpit(element, ACTIONS.PAGE_SEND_TO, { target, message });
  return /** @type {Promise<void>} */ (done);
}

/**
 * Subscribes the area of the element to messages from the other areas. A message can arrive
 * before the cockpit has confirmed the subscription; such messages wait in a queue and go to the
 * handler, in order, as soon as the subscription id is known.
 *
 * @param {EventTarget} element
 * @param {(message: unknown, from: string) => void} handler
 * @returns {import('./index.js').BcSubscription}
 */
export function receiveMessage(element, handler) {
  /** @type {string | undefined} */
  let id;
  let cancelled = false;
  /** @type {import('./index.js').BcMessage[]} */
  const queue = [];

  const deliver = ({ message, from }) => handler(message, from);
  const listener = (/** @type {CustomEvent} */ event) => {
    const incoming = event.detail;
    if (!incoming || cancelled) return;
    if (id === undefined) queue.push(incoming);
    else if (incoming.subscriptionId === id) deliver(incoming);
  };
  element.addEventListener(MESSAGE_EVENT, listener);

  const ready = requestFromCockpit(element, ACTIONS.PAGE_SUBSCRIBE, {}).then((answer) => {
    id = /** @type {any} */ (answer)?.subscriptionId;
    const backlog = queue.splice(0);
    if (cancelled) return;
    backlog.filter((incoming) => incoming.subscriptionId === id).forEach(deliver);
  });
  ready.catch(() => element.removeEventListener(MESSAGE_EVENT, listener));

  const unsubscribe = async () => {
    if (cancelled) return;
    cancelled = true;
    element.removeEventListener(MESSAGE_EVENT, listener);
    await ready.catch(() => undefined);
    if (id !== undefined) await requestFromCockpit(element, ACTIONS.PAGE_UNSUBSCRIBE, { subscriptionId: id });
  };
  return { ready, unsubscribe };
}

/**
 * Makes the cockpit show a toast.
 *
 * @param {EventTarget} element
 * @param {import('./index.js').BcNotification} notification
 * @returns {Promise<void>}
 */
export function showNotification(element, { level, text, sticky = false }) {
  const done = requestFromCockpit(element, ACTIONS.COCKPIT_SHOW_NOTIFICATION, { level, text, sticky });
  return /** @type {Promise<void>} */ (done);
}

/**
 * Makes the cockpit show a web component in a modal dialog. The promise resolves with the value
 * the dialog is closed with, and never times out.
 *
 * @param {EventTarget} element
 * @param {import('./index.js').BcElementRef} dialog which element of which entry to show
 * @param {unknown} [data] arrives in the dialog's element as property `data`
 * @returns {Promise<unknown>}
 */
export function openDialog(element, { element: name, entry }, data) {
  const what = { element: name, entry, data };
  return requestFromCockpit(element, ACTIONS.COCKPIT_OPEN_DIALOG, what);
}

/**
 * Closes the dialog that contains the element.
 *
 * @param {EventTarget} element
 * @param {unknown} [result] what the promise of `openDialog` resolves with
 * @returns {Promise<void>}
 */
export function closeDialog(element, result) {
  const done = requestFromCockpit(element, ACTIONS.COCKPIT_CLOSE_DIALOG, { result });
  return /** @type {Promise<void>} */ (done);
}

/** The two messaging functions every user task and case object offers. */
const messagingOf = (element) => ({
  sendTo: (target, message) => sendTo(element, target, message),
  receiveMessage: (handler) => receiveMessage(element, handler),
});

/**
 * Turns the plain user task of the GUI API into an object that also has the task's actions.
 *
 * @param {EventTarget} element
 * @param {Record<string, any>} data
 * @returns {import('./index.js').BcUserTask}
 */
export function toBcUserTask(element, data) {
  const userTaskId = data.id;
  const act = (action, extra = {}) => requestFromCockpit(element, action, { userTaskId, ...extra });
  return {
    ...data,
    open: () => act(ACTIONS.USER_TASK_OPEN),
    navigateToWorkflow: () => act(ACTIONS.USER_TASK_NAVIGATE_TO_WORKFLOW),
    claim: () => act(ACTIONS.USER_TASK_CLAIM),
    unclaim: () => act(ACTIONS.USER_TASK_UNCLAIM),
    assign: (userId) => act(ACTIONS.USER_TASK_ASSIGN, { userId }),
    unassign: (userId) => act(ACTIONS.USER_TASK_UNASSIGN, { userId }),
    ...messagingOf(element),
  };
}

/**
 * Turns the plain case of the GUI API into an object that also has the case's actions.
 *
 * @param {EventTarget} element
 * @param {Record<string, any>} data
 * @returns {import('./index.js').BcWorkflow}
 */
export function toBcWorkflow(element, data) {
  const workflowId = data.id;
  const getUserTasks = async (activeOnly, limitListAccordingToCurrentUsersPermissions) => {
    const answer = await requestFromCockpit(element, ACTIONS.WORKFLOW_GET_USER_TASKS, {
      workflowId,
      activeOnly,
      limitListAccordingToCurrentUsersPermissions,
    });
    return (/** @type {any[]} */ (answer) ?? []).map((task) => toBcUserTask(element, task));
  };
  return {
    ...data,
    navigateToWorkflow: () =>
      requestFromCockpit(element, ACTIONS.WORKFLOW_NAVIGATE_TO_WORKFLOW, { workflowId }),
    getUserTasks,
    ...messagingOf(element),
  };
}
