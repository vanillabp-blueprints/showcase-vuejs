import { elementPrefix } from '@acme/bc-module-kit';

// The names the HTML standard reserves although they look like names of custom elements.
const RESERVED_NAMES = new Set([
  'annotation-xml',
  'color-profile',
  'font-face',
  'font-face-src',
  'font-face-uri',
  'font-face-format',
  'font-face-name',
  'missing-glyph',
]);

// A lower-case letter first, then letters, digits, dots, underscores and hyphens, with at least one
// hyphen. The hyphen is checked on its own: one expression with two runs of the same characters
// around it can split a long row of hyphens in many ways and takes quadratic time.
const isValidCustomElementName = (name: string): boolean =>
  /^[a-z][a-z0-9._-]*$/.test(name) && name.includes('-') && !RESERVED_NAMES.has(name);

/**
 * Why the cockpit refuses a web component name of a module, or `undefined` when it accepts it.
 * `prefixOfModule` is the prefix with its hyphen; `prefixesOfOthers` those of the other modules.
 */
export function whyNameIsRefused(name: string, prefixOfModule: string, prefixesOfOthers: readonly string[]): string | undefined {
  if (!isValidCustomElementName(name)) return `"${name}" is no valid name of a custom element.`;
  if (!name.startsWith(prefixOfModule)) return `"${name}" does not start with "${prefixOfModule}".`;
  const longer = prefixesOfOthers.find((other) => other.length > prefixOfModule.length && name.startsWith(other));
  if (longer !== undefined) return `"${name}" starts with "${longer}", the prefix of another module.`;
  return undefined;
}

/** The prefix of a module with the hyphen that ends it. */
export const prefixWithHyphenOf = (workflowModuleId: string): string => `${elementPrefix(workflowModuleId)}-`;
