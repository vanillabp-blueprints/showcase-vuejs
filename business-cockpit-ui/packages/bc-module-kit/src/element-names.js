/**
 * Names for the web components of a module.
 *
 * Every module registers its components in the single `customElements` registry of the page, and
 * a name can be registered only once. So a name has three parts:
 *
 *     taxi-ride-mvaro4w0-taxi-ride--assess-risk--form
 *     \_______/ \______/ \_____________________________/
 *      prefix   build id          short name
 *
 * - The prefix is derived from the module id and separates modules from each other.
 * - The build id changes with every build; a rebuilt module gets fresh names and can be loaded again without reloading the page.
 * - The short name is built from BPMN ids, so it is unique inside the module.
 *
 * @module @acme/bc-module-kit/element-names
 */

/** Words with a hyphen that HTML nevertheless forbids as custom element names. */
const FORBIDDEN = new Set([
  'annotation-xml', 'color-profile', 'font-face', 'font-face-src',
  'font-face-uri', 'font-face-format', 'font-face-name', 'missing-glyph',
]);

const quote = (value) => (typeof value === 'string' ? `"${value}"` : String(value));

/** Inserts a hyphen at camelCase borders and lowercases. */
const splitCamelCase = (text) => text.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/**
 * Derives the prefix of a module's web components from its id. An id may be any string, but a
 * custom element name must begin with a lowercase letter and contain no uppercase letter.
 *
 * Steps: split at camelCase borders and lowercase; turn every run of characters outside
 * `a-z`, `0-9` and `-` into one hyphen; trim hyphens at both ends; if the result does not start
 * with a letter, put `wm-` before it.
 *
 * `taxi-ride` and `TaxiRide` give `taxi-ride`, `loan_approval.2` gives `loan-approval-2`, and
 * `4711` gives `wm-4711`.
 *
 * @param {string} workflowModuleId the id the module registers under at the cockpit
 * @returns {string}
 */
export function elementPrefix(workflowModuleId) {
  if (typeof workflowModuleId !== 'string') {
    throw new TypeError(`A module id has to be a string, got ${quote(workflowModuleId)}`);
  }
  const prefix = splitCamelCase(workflowModuleId)
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return /^[a-z]/.test(prefix) ? prefix : `wm-${prefix}`;
}

/** Lowercase words of letters and digits joined by single hyphens. */
const WELL_FORMED = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Turns a BPMN id (process id or task definition) into one segment of a short name. Same idea
 * as `elementPrefix`, but every run of hyphens collapses too and no `wm-` is added, since a
 * segment never opens a name. The result has no `--` and no hyphen at either end.
 *
 * `TaxiRide` gives `taxi-ride`; `assessRisk` and `assess_risk` both give `assess-risk`.
 *
 * @param {unknown} bpmnId
 * @param {string} what what the id stands for, used in the error message
 * @returns {string}
 */
function segmentOfBpmnId(bpmnId, what) {
  if (typeof bpmnId !== 'string') {
    throw new TypeError(`The ${what} has to be a string, got ${quote(bpmnId)}`);
  }
  const segment = splitCamelCase(bpmnId)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!segment) {
    throw new TypeError(`The ${what} ${quote(bpmnId)} holds no letter or digit and cannot be part of a web component name`);
  }
  return segment;
}

/**
 * Accepts a value that has to be a segment already.
 *
 * @param {unknown} value
 * @param {string} what
 * @returns {string}
 */
function requireSegment(value, what) {
  if (typeof value === 'string' && WELL_FORMED.test(value)) return value;
  throw new TypeError(
    `The ${what} has to be lowercase letters and digits, words joined by one hyphen, no hyphen at either end; got ${quote(value)}`,
  );
}

/**
 * @typedef {object} ElementNames
 * @property {(bpmnProcessId: string, part: string) => string} workflow
 *   name of a part of a case: `<prefix>-<build id>-<process>--<part>`
 * @property {(process: string, task: string, part: string) => string} userTask
 *   name of a part of a user task: `<prefix>-<build id>-<process>--<task>--<part>`
 * @property {(shortName: string) => string} custom
 *   name of any other part: `<prefix>-<build id>-<short name>`
 */

/**
 * Creates the three functions a module uses to name its web components. All names begin with
 * `<prefix>-<build id>-`; what follows is one or more segments separated by `--`.
 *
 * - `workflow(process, part)` gives `<process>--<part>`
 * - `userTask(process, task, part)` gives `<process>--<task>--<part>`
 * - `custom(shortName)` gives the short name unchanged
 *
 * Process and task come from BPMN ids and are converted as described at `segmentOfBpmnId`;
 * `part` and the custom short name must already be well formed. Since a segment never contains
 * `--`, the number of segments tells the kind of name and different inputs never share a name,
 * except BPMN ids which differ only in case or in characters that turn into a hyphen (such as
 * `assess_risk` and `assessRisk`). `defineBcElement` reports that collision.
 *
 * A module creates the functions once in a file of its own that all its entries import; its build
 * script writes the module id and the build id into `bc-build.js` first:
 *
 *     import { createElementNames } from "@acme/bc-module-kit";
 *     import { WORKFLOW_MODULE_ID, BUILD_ID } from "./bc-build.js";
 *
 *     export const names = createElementNames(WORKFLOW_MODULE_ID, BUILD_ID);
 *     // names.userTask('TaxiRide', 'assessRisk', 'form')
 *     //   -> 'taxi-ride-mvaro4w0-taxi-ride--assess-risk--form'
 *     // names.workflow('TaxiRide', 'page')
 *     //   -> 'taxi-ride-mvaro4w0-taxi-ride--page'
 *     // names.custom('price-chart') === 'taxi-ride-mvaro4w0-price-chart'
 *
 * @param {string} workflowModuleId the id the module registers under at the cockpit
 * @param {string} buildId lowercase letters and digits, new for every build, e.g. `Date.now().toString(36)`
 * @returns {Readonly<ElementNames>}
 */
export function createElementNames(workflowModuleId, buildId) {
  const prefix = elementPrefix(workflowModuleId);
  if (typeof buildId !== 'string' || !/^[a-z0-9]+$/.test(buildId)) {
    throw new TypeError(`A build id has to be lowercase letters and digits, e.g. Date.now().toString(36); got ${quote(buildId)}`);
  }
  const assemble = (...segments) => {
    const name = `${prefix}-${buildId}-${segments.join('--')}`;
    if (FORBIDDEN.has(name)) throw new TypeError(`HTML reserves the name "${name}"; it cannot name a web component`);
    return name;
  };
  return Object.freeze({
    workflow: (bpmnProcessId, part) =>
      assemble(segmentOfBpmnId(bpmnProcessId, 'BPMN process id'), requireSegment(part, 'part')),
    userTask: (bpmnProcessId, taskDefinition, part) =>
      assemble(
        segmentOfBpmnId(bpmnProcessId, 'BPMN process id'),
        segmentOfBpmnId(taskDefinition, 'task definition'),
        requireSegment(part, 'part'),
      ),
    custom: (shortName) => assemble(requireSegment(shortName, 'short name of a web component')),
  });
}
