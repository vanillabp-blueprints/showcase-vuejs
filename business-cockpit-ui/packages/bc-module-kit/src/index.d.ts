export * from '@acme/bc-types';
// Type declarations of @acme/bc-module-kit. The shapes of the GUI API (user task, case, current
// user) belong to the types library of the cockpit; the kit reads only a few fields of them and so
// accepts them as loose records.

/** Plain JSON from the GUI API: a user task, a case or the current user. */
export type GuiApiData = { id?: string; [field: string]: any };

/** One text per language, keyed by language code such as 'en' or 'de'. */
export interface Translatable {
  [languageKey: string]: string;
}

export interface Column {
  title: Translatable;
  /** Where the cell's value lives inside the user task or case. */
  path: string;
  type?: 'value' | 'i18n' | 'person' | 'date' | 'date-time' | 'time';
  priority: number;
  width: string;
  show: boolean;
  sortable: boolean;
  filterable: boolean;
  resizeable: boolean;
}

/** Points from a data entry to a web component and to the visual entry which defines it. */
export interface BcElementRef {
  element: string;
  entry: string;
}

/**
 * Maps an area to the name of its web component. Every cockpit knows the area 'all'; a cockpit may
 * add areas such as 'body' and 'actions'. It renders the areas it knows, skips the rest, and falls
 * back to the component of 'all' if it has no areas.
 */
export type PageAreas = { [area: string]: string };

/** Either one web component (the area 'all') or one per area. */
export interface BcPageParts {
  element: string | PageAreas;
  entry: string;
}

export type ColumnsOfUserTaskFunction<U = GuiApiData> =
  (userTask: U) => Column[] | undefined;
export type ColumnsOfWorkflowFunction<W = GuiApiData> =
  (workflow: W) => Column[] | undefined;
/** Returns undefined for a user task that is not this module's. */
export type UserTaskFormFunction<U = GuiApiData> =
  (userTask: U) => BcPageParts | undefined;
/** Returns undefined for a case that is not this module's. */
export type WorkflowPageFunction<W = GuiApiData> =
  (workflow: W) => BcPageParts | undefined;
/**
 * Parts to show in the cockpit header. It receives the signed-in user, or undefined when nobody
 * is signed in, and returns undefined when this user gets no parts.
 */
export type HeaderFunction<U = GuiApiData> = (
  user: U | undefined,
) => BcPageParts[] | undefined | Promise<BcPageParts[] | undefined>;

// --- manifest ----------------------------------------------------------------------------------

export interface BcManifest {
  manifestVersion: 1;
  buildVersion?: string;
  buildTimestamp?: string;
  /** Entry name to file; the file is relative to the manifest. */
  entries: { readonly [entry: string]: string };
}

export declare const MANIFEST_FILE_NAME: 'bc-manifest.json';
export declare const MANIFEST_VERSION: 1;
export declare class BcManifestError extends Error {
  readonly problems: string[];
  constructor(problems: string[]);
}
export declare function checkManifest(manifest: unknown): string[];
export declare function readManifest(source: string | object): BcManifest;
export declare function createManifest(options: {
  entries: Record<string, string>;
  buildVersion?: string;
  buildTimestamp?: string | Date;
}): BcManifest;
export declare function entryUrl(
  manifest: BcManifest,
  entry: string,
  manifestUrl: string | URL,
): string | undefined;

// --- event protocol ----------------------------------------------------------------------------

export declare const REQUEST_EVENT: 'bc-request';
export declare const RESPONSE_EVENT: 'bc-response';
export declare const MESSAGE_EVENT: 'bc-message';
export declare const ACTIONS: Readonly<{
  USER_TASK_OPEN: 'userTask.open';
  USER_TASK_NAVIGATE_TO_WORKFLOW: 'userTask.navigateToWorkflow';
  USER_TASK_CLAIM: 'userTask.claim';
  USER_TASK_UNCLAIM: 'userTask.unclaim';
  USER_TASK_ASSIGN: 'userTask.assign';
  USER_TASK_UNASSIGN: 'userTask.unassign';
  WORKFLOW_NAVIGATE_TO_WORKFLOW: 'workflow.navigateToWorkflow';
  WORKFLOW_GET_USER_TASKS: 'workflow.getUserTasks';
  PAGE_SEND_TO: 'page.sendTo';
  PAGE_SUBSCRIBE: 'page.subscribe';
  PAGE_UNSUBSCRIBE: 'page.unsubscribe';
  COCKPIT_SHOW_NOTIFICATION: 'cockpit.showNotification';
  COCKPIT_OPEN_DIALOG: 'cockpit.openDialog';
  COCKPIT_CLOSE_DIALOG: 'cockpit.closeDialog';
}>;
export type BcErrorCode =
  | 'UNKNOWN_ACTION' | 'REFUSED' | 'FAILED' | 'NO_TARGET' | 'TIMEOUT' | 'DISCONNECTED';
export declare const ERROR_CODES: Readonly<{ [Code in BcErrorCode]: Code }>;
export declare const DEFAULT_TIMEOUT_MS: 30000;
export declare const ACTIONS_WITHOUT_TIMEOUT: readonly string[];

/** Payload (`detail`) of a `bc-request` event. */
export interface BcRequest {
  requestId: string;
  action: string;
  args: Record<string, unknown>;
}

/** Payload (`detail`) of a `bc-response` event. */
export type BcResponse =
  | { requestId: string; ok: true; result?: unknown }
  | {
      requestId: string;
      ok: false;
      error: { code: BcErrorCode | string; status?: number; message?: string };
    };

/** Payload (`detail`) of a `bc-message` event. */
export interface BcMessage {
  subscriptionId: string;
  from: string;
  message: unknown;
}

export declare class BcRequestError extends Error {
  readonly code: BcErrorCode | string;
  readonly status?: number;
  readonly action: string;
  constructor(details: {
    code: string;
    message?: string;
    status?: number;
    action: string;
  });
}

export interface BcSubscription {
  /** Settles when the cockpit has confirmed the subscription. */
  ready: Promise<void>;
  /** Ends the subscription. */
  unsubscribe: () => Promise<void>;
}

export type MessageHandler = (message: unknown, from: string) => void;

export interface BcPageMessaging {
  sendTo: (target: string, message: unknown) => Promise<void>;
  receiveMessage: (handler: MessageHandler) => BcSubscription;
}

export type BcUserTask<U = GuiApiData> = U & BcPageMessaging & {
  open: () => Promise<void>;
  navigateToWorkflow: () => Promise<void>;
  assign: (userId: string) => Promise<void>;
  unassign: (userId: string) => Promise<void>;
  claim: () => Promise<void>;
  unclaim: () => Promise<void>;
};

export type BcWorkflow<W = GuiApiData, U = GuiApiData> =
  W & BcPageMessaging & {
  navigateToWorkflow: () => Promise<void>;
  getUserTasks: (
    activeOnly: boolean,
    limitListAccordingToCurrentUsersPermissions: boolean,
  ) => Promise<Array<BcUserTask<U>>>;
};

export interface BcNotification {
  level: 'info' | 'success' | 'warning' | 'error';
  /** Written in the language the part received as its `language` property. */
  text: string;
  /** If true the toast stays until the user dismisses it. */
  sticky?: boolean;
}

export declare function requestFromCockpit(
  element: EventTarget,
  action: string,
  args?: Record<string, unknown>,
  timeoutMs?: number,
): Promise<unknown>;
export declare function rejectOpenRequests(element: EventTarget): void;
export declare function sendTo(
  element: EventTarget,
  target: string,
  message: unknown,
): Promise<void>;
export declare function receiveMessage(element: EventTarget, handler: MessageHandler): BcSubscription;
export declare function showNotification(
  element: EventTarget,
  notification: BcNotification,
): Promise<void>;
export declare function openDialog(
  element: EventTarget,
  dialog: BcElementRef,
  data?: unknown,
): Promise<unknown>;
export declare function closeDialog(
  element: EventTarget,
  result?: unknown,
): Promise<void>;
export declare function toBcUserTask<U extends GuiApiData>(
  element: EventTarget,
  data: U,
): BcUserTask<U>;
export declare function toBcWorkflow<W extends GuiApiData>(
  element: EventTarget,
  data: W,
): BcWorkflow<W>;

// --- web components ----------------------------------------------------------------------------

/** Argument of `mount` and `update`: the properties the cockpit set plus the cockpit's functions. */
export interface BcElementProps {
  /** Set on the page of a user task. */
  userTask?: BcUserTask;
  /** Set on the page of a case. */
  workflow?: BcWorkflow;
  /** Area of the page the part sits in; 'all' for a part that shows the whole page. */
  area?: string;
  language?: string;
  currentUser?: GuiApiData;
  /** Set on parts outside user task and case pages: id, version and uri of the module. */
  workflowModule?: { id: string; version?: string; uri?: string };
  /** Set on a dialog: the value given to `openDialog`. */
  data?: unknown;
  /** The web component itself. */
  element: HTMLElement;
  showNotification: (notification: BcNotification) => Promise<void>;
  openDialog: (dialog: BcElementRef, data?: unknown) => Promise<unknown>;
  closeDialog: (result?: unknown) => Promise<void>;
  sendTo: (target: string, message: unknown) => Promise<void>;
  receiveMessage: (handler: MessageHandler) => BcSubscription;
  /** Escape hatch for any other action, such as one added by an extension point of this cockpit. */
  request: (
    action: string,
    args?: Record<string, unknown>,
    timeoutMs?: number,
  ) => Promise<unknown>;
  [property: string]: unknown;
}

export interface BcElementFunctions {
  mount: (root: ShadowRoot, props: BcElementProps) => void;
  update?: (root: ShadowRoot, props: BcElementProps) => void;
  unmount?: (root: ShadowRoot) => void;
}

export declare const HOST_PROPERTIES: readonly string[];
export declare function defineBcElement(
  name: string,
  functions: BcElementFunctions,
  options?: { properties?: string[] },
): CustomElementConstructor;

// --- names of web components -------------------------------------------------------------------

/** Derives the prefix of a module's web components: `TaxiRide` gives `taxi-ride`, `4711` gives `wm-4711`. */
export declare function elementPrefix(workflowModuleId: string): string;

/**
 * Builders for the names of a module's web components. A name reads `<prefix>-<build id>-<short
 * name>`; the short name consists of segments separated by `--`, and a segment is lowercase
 * letters and digits with single hyphens between words.
 */
export interface ElementNames {
  /**
   * Part of a case: `<prefix>-<build id>-<process>--<part>`, e.g.
   * `workflow('TaxiRide', 'page')` gives `taxi-ride-mvaro4w0-taxi-ride--page`.
   */
  workflow(bpmnProcessId: string, part: string): string;
  /**
   * Part of a user task: `<prefix>-<build id>-<process>--<task>--<part>`, e.g.
   * `userTask('TaxiRide', 'assessRisk', 'form')` gives
   * `taxi-ride-mvaro4w0-taxi-ride--assess-risk--form`.
   */
  userTask(bpmnProcessId: string, taskDefinition: string, part: string): string;
  /** Any other part: `<prefix>-<build id>-<short name>`; the short name must not contain `--`. */
  custom(shortName: string): string;
}

/**
 * Creates the name builders of one module and build. The build id is lowercase letters and
 * digits. BPMN ids are normalised like the module id in `elementPrefix` and runs of hyphens
 * collapse, so ids which differ only in those characters (`assess_risk`, `assessRisk`) collide.
 */
export declare function createElementNames(
  workflowModuleId: string,
  buildId: string,
): Readonly<ElementNames>;
