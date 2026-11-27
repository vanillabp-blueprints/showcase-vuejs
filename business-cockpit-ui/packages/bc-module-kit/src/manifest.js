/**
 * bc-manifest.json: the list of entries a workflow module offers, and where their files are.
 *
 * @module @acme/bc-module-kit/manifest
 */

/** The manifest always sits under this name at the root of the module's web path. */
export const MANIFEST_FILE_NAME = 'bc-manifest.json';

/** The format version this kit can write and read. */
export const MANIFEST_VERSION = 1;

/** A manifest that breaks the format; `problems` holds one sentence per broken rule. */
export class BcManifestError extends Error {
  /** @param {string[]} problems */
  constructor(problems) {
    super(`bc-manifest.json is invalid:\n- ${problems.join('\n- ')}`);
    this.name = 'BcManifestError';
    this.problems = problems;
  }
}

const hasScheme = (text) => /^[a-z][a-z0-9+.-]*:/i.test(text);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/**
 * Explains why a file reference is not allowed, or returns undefined when it is. A reference
 * has to point below the manifest: relative, without a scheme and without `..`.
 *
 * @param {unknown} file
 * @returns {string | undefined}
 */
function whyFileIsWrong(file) {
  if (typeof file !== 'string' || file === '') return 'is not a string with content';
  if (hasScheme(file) || file.startsWith('//')) return 'is an absolute address; it has to be relative to the manifest';
  if (file.startsWith('/')) return 'begins with "/"; it has to be relative to the manifest';
  if (file.split(/[?#]/, 1)[0].split('/').includes('..')) return 'climbs out of the module\'s web path with ".."';
  return undefined;
}

/**
 * Lists every rule a parsed manifest breaks; an empty list means it is fine. Unknown fields are
 * tolerated.
 *
 * @param {unknown} manifest
 * @returns {string[]}
 */
export function checkManifest(manifest) {
  if (!isObject(manifest)) return ['the manifest is not a JSON object'];

  const fields = /** @type {any} */ (manifest);
  const { manifestVersion, buildVersion, buildTimestamp, entries } = fields;
  const problems = [];

  if (!Number.isInteger(manifestVersion) || manifestVersion < 1) {
    problems.push('"manifestVersion" has to be an integer, 1 or more');
  } else if (manifestVersion > MANIFEST_VERSION) {
    problems.push(`"manifestVersion" is ${manifestVersion}, this kit knows up to ${MANIFEST_VERSION}`);
  }
  if (buildVersion !== undefined && typeof buildVersion !== 'string') problems.push('"buildVersion" has to be a string');
  const timestampIsBad = typeof buildTimestamp !== 'string' || Number.isNaN(Date.parse(buildTimestamp));
  if (buildTimestamp !== undefined && timestampIsBad) {
    problems.push('"buildTimestamp" has to be a date with time, such as 2026-10-16T09:30:00Z');
  }
  if (!isObject(entries)) {
    problems.push('"entries" has to be an object that maps entry names to files');
    return problems;
  }
  for (const [name, file] of Object.entries(entries)) {
    if (name === '') problems.push('an entry has an empty name');
    if (name.startsWith('./')) problems.push(`the entry "${name}" begins with "./"; use "${name.slice(2)}"`);
    const reason = whyFileIsWrong(file);
    if (reason) problems.push(`the file of the entry "${name}" ${reason}`);
  }
  return problems;
}

/**
 * Parses (if given text), validates and returns a frozen copy of a manifest.
 *
 * @param {string | object} source JSON text or an already parsed object
 * @returns {import('./index.js').BcManifest}
 * @throws {BcManifestError}
 */
export function readManifest(source) {
  let parsed = source;
  if (typeof source === 'string') {
    try {
      parsed = JSON.parse(source);
    } catch (error) {
      throw new BcManifestError([`the text cannot be parsed as JSON: ${/** @type {Error} */ (error).message}`]);
    }
  }
  const problems = checkManifest(parsed);
  if (problems.length) throw new BcManifestError(problems);
  const { entries, ...others } = /** @type {any} */ (parsed);
  return Object.freeze({ ...others, entries: Object.freeze({ ...entries }) });
}

/**
 * Makes the manifest a module's build writes next to its bundles.
 *
 * @param {object} options
 * @param {Record<string, string>} options.entries entry name to file path relative to the manifest
 * @param {string} [options.buildVersion]
 * @param {string | Date} [options.buildTimestamp] now, unless given
 * @returns {import('./index.js').BcManifest}
 * @throws {BcManifestError}
 */
export function createManifest(options) {
  const { entries, buildVersion, buildTimestamp = new Date() } = options;
  const stamp = buildTimestamp instanceof Date ? buildTimestamp.toISOString() : buildTimestamp;
  return readManifest({
    manifestVersion: MANIFEST_VERSION,
    ...(buildVersion !== undefined && { buildVersion }),
    buildTimestamp: stamp,
    entries,
  });
}

/**
 * Resolves the file of an entry against the address of the manifest.
 *
 * @param {import('./index.js').BcManifest} manifest
 * @param {string} entry
 * @param {string | URL} manifestUrl where the manifest was loaded from
 * @returns {string | undefined} undefined if the manifest has no such entry
 */
export function entryUrl(manifest, entry, manifestUrl) {
  return Object.hasOwn(manifest.entries, entry) ? new URL(manifest.entries[entry], manifestUrl).href : undefined;
}
