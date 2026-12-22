/**
 * What `bc-check-entries` verifies about the built entries of a module. Plain Node.js, no
 * dependencies.
 *
 * @module @acme/bc-module-kit/check
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { EXPORT_NAMES } from '@acme/bc-types';
import { readManifest } from './manifest.js';

/** Size budget of a data entry together with every file it pulls in: 32 KiB, uncompressed. */
export const DEFAULT_LIMIT_BYTES = 32 * 1024;

/** Packages that must not end up in a data entry; matched against the inputs of a bundler metafile. A trailing slash marks a scope or family. */
export const FRAMEWORK_PACKAGES = Object.freeze([
  'react', 'react-dom', 'scheduler', 'vue', '@vue/', '@angular/', 'zone.js',
  'preact', 'svelte', 'solid-js', 'lit', 'lit-html', 'lit-element', '@lit/',
]);

/** Text fragments that survive minification and give a framework away when no metafile is at hand. */
export const FRAMEWORK_MARKERS = Object.freeze([
  { framework: 'react', marker: '@license React' },
  { framework: 'react', marker: 'react.transitional.element' },
  ...['__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE', '__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED']
    .map((marker) => ({ framework: 'react', marker })),
  { framework: 'vue', marker: '__vue_app__' },
  { framework: 'vue', marker: '__v_isRef' },
  { framework: 'angular', marker: '@license Angular' },
  { framework: 'angular', marker: 'ɵɵdefineComponent' },
  { framework: 'zone.js', marker: '__zone_symbol__' },
  { framework: 'lit', marker: 'litHtmlVersions' },
]);

const UNIT_FACTORS = { b: 1, k: 1024, kb: 1024, m: 1024 ** 2, mb: 1024 ** 2 };

/**
 * Converts `32kb`, `0.5mb`, `32768` and the like into bytes (1 kb = 1024 bytes).
 *
 * @param {string | number} value
 * @returns {number}
 */
export function parseLimit(value) {
  if (typeof value === 'number') return value;
  // Trimming first leaves one place for blanks in the expression. With blanks allowed at the end
  // as well, a long row of blanks could be split in many ways and the check took quadratic time.
  const parts = /^(\d+(?:\.\d+)?)\s*(b|kb|k|mb|m)?$/i.exec(value.trim());
  if (!parts) throw new Error(`"${value}" is not a size; try 32kb or 32768`);
  return Math.round(Number(parts[1]) * UNIT_FACTORS[(parts[2] ?? 'b').toLowerCase()]);
}

/**
 * Names the frameworks whose marker text occurs in the source.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function findFrameworkCode(source) {
  return [...new Set(FRAMEWORK_MARKERS.filter(({ marker }) => source.includes(marker)).map(({ framework }) => framework))];
}

const DYNAMIC_IMPORT = /(?:^|[^.\w$])import\s*\(\s*["']([^"'\n]+)["']\s*\)/g;

/** A character which may stand between `import` or `export` and the string it imports. */
const CLAUSE_CHARACTER = /[\w$*{}\s,]/;
/** A character which, in front of `import` or `export`, makes the word part of a longer name. */
const NAME_CHARACTER = /[.\w$]/;
const QUOTE = /["']/g;

/**
 * Says whether `import` or `export` starts at `index` as a word of its own.
 *
 * @param {string} source
 * @param {number} index
 */
function keywordAt(source, index) {
  return (source.startsWith('import', index) || source.startsWith('export', index))
    && (index === 0 || !NAME_CHARACTER.test(source[index - 1]));
}

/**
 * Says whether the quote at `quote` opens the string of a static import or export. That is the
 * case for `import "x"` and for `import ... from "x"`, where only names, braces, commas, stars
 * and blanks stand between the two words.
 *
 * @param {string} source
 * @param {number} quote
 */
function opensStaticImport(source, quote) {
  let start = quote;
  while (start > 0 && CLAUSE_CHARACTER.test(source[start - 1])) start -= 1;
  let end = quote;
  while (end > start && /\s/.test(source[end - 1])) end -= 1;
  if (end - 6 >= start && keywordAt(source, end - 6)) return true;
  if (end - 4 < start || !source.startsWith('from', end - 4)) return false;
  for (let index = start; index + 6 <= end - 4; index += 1) {
    if (keywordAt(source, index)) return true;
  }
  return false;
}

/**
 * Adds the strings of the static imports and exports of a file to `specifiers`.
 *
 * A regular expression which starts at every `import` and reads up to the string must read the
 * same text again for every later `import`. With hostile input that takes quadratic time. This
 * loop starts at the quotes instead and reads back. A quote is no character of the text between
 * the two words, so every character is read a fixed number of times.
 *
 * @param {string} source
 * @param {Set<string>} specifiers
 */
function addStaticImports(source, specifiers) {
  QUOTE.lastIndex = 0;
  let quote;
  while ((quote = QUOTE.exec(source)) !== null) {
    const open = quote.index;
    let close = open + 1;
    while (close < source.length && !'"\'\n'.includes(source[close])) close += 1;
    if (close === open + 1 || close === source.length || source[close] === '\n') continue;
    if (!opensStaticImport(source, open)) continue;
    specifiers.add(source.slice(open + 1, close));
    QUOTE.lastIndex = close + 1;
  }
}

/**
 * Collects the module specifiers of static imports and of dynamic imports with a literal string.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function importsOf(source) {
  const specifiers = new Set();
  addStaticImports(source, specifiers);
  for (const [, specifier] of source.matchAll(DYNAMIC_IMPORT)) specifiers.add(specifier);
  return [...specifiers];
}

/** A manifest file reference without its query or fragment. */
const withoutSuffix = (file) => file.split(/[?#]/, 1)[0];

/**
 * Loads an esbuild metafile and returns a lookup from an output file to the inputs it was built from.
 *
 * @param {string} metafilePath
 * @returns {(file: string) => string[] | undefined}
 */
function inputsLookup(metafilePath) {
  const { outputs = {} } = JSON.parse(readFileSync(metafilePath, 'utf8'));
  const known = Object.entries(outputs).map(([output, details]) => ({
    tail: sep + output.split('/').join(sep).replace(/^(\.\.?[\\/])+/, ''),
    inputs: Object.keys(details.inputs ?? {}),
  }));
  return (file) => known.find(({ tail }) => file.endsWith(tail))?.inputs;
}

/**
 * Returns the package name when an input path lies inside a framework package.
 *
 * @param {string} input
 * @returns {string | undefined} for example `@angular/core`
 */
function frameworkPackageOf(input) {
  const pieces = input.split(/[\\/]node_modules[\\/]|^node_modules[\\/]/);
  if (pieces.length < 2) return undefined;
  const path = pieces.at(-1).split(/[\\/]/);
  const name = path[0].startsWith('@') ? `${path[0]}/${path[1]}` : path[0];
  const matches = FRAMEWORK_PACKAGES.some((known) => (known.endsWith('/') ? name.startsWith(known) : name === known));
  return matches ? name : undefined;
}

/**
 * Checks the entries a manifest lists. Each needs an existing file. Each data entry, counted
 * with every file it imports, has to stay within the size limit, import only relative paths and
 * contain no framework code. Data entries are the keys of `EXPORT_NAMES` plus `options.dataEntries`
 * (a module's own, such as `Header`); visual entries are only checked for their file.
 *
 * @param {string} manifestPath
 * @param {{ limit?: number | string, dataEntries?: string[],
 *   metafile?: string }} [options]
 * @returns {{ problems: string[],
 *   dataEntries: Array<{ entry: string, files: string[], bytes: number }> }}
 */
export function checkEntries(manifestPath, options = {}) {
  const limit = parseLimit(options.limit ?? DEFAULT_LIMIT_BYTES);
  const ownDataEntries = options.dataEntries ?? [];
  const dataEntryNames = new Set([...Object.keys(EXPORT_NAMES), ...ownDataEntries]);
  const inputsOfFile = options.metafile ? inputsLookup(resolve(options.metafile)) : () => undefined;
  const root = dirname(resolve(manifestPath));
  const relative = (file) => file.slice(root.length + 1);
  const problems = [];
  const dataEntries = [];

  let manifest;
  try {
    manifest = readManifest(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    return { problems: [/** @type {Error} */ (error).message], dataEntries };
  }

  for (const [entry, file] of Object.entries(manifest.entries)) {
    const start = resolve(root, withoutSuffix(file));
    if (!existsSync(start) || !statSync(start).isFile()) {
      problems.push(`${entry}: file ${file} is missing`);
      continue;
    }
    if (!dataEntryNames.has(entry)) continue;

    // Walk the import graph from the entry file; every reachable file counts towards the size.
    const reached = [];
    const pending = [start];
    while (pending.length) {
      const file = /** @type {string} */ (pending.pop());
      if (reached.includes(file)) continue;
      reached.push(file);
      const source = readFileSync(file, 'utf8');
      const shown = relative(file);

      for (const framework of findFrameworkCode(source)) {
        problems.push(`${entry}: ${shown} has code of ${framework}; data entries must not bundle a framework`);
      }
      for (const input of inputsOfFile(file) ?? []) {
        const framework = frameworkPackageOf(input);
        if (framework) problems.push(`${entry}: ${shown} includes ${input} from the package ${framework}; data entries must not bundle a framework`);
      }
      for (const specifier of importsOf(source)) {
        if (!/^\.\.?\//.test(specifier)) {
          problems.push(`${entry}: ${shown} imports "${specifier}"; entries may import only their own module's files by relative path`);
          continue;
        }
        const target = resolve(dirname(file), withoutSuffix(specifier));
        if (!target.startsWith(root + sep)) problems.push(`${entry}: ${shown} imports ${specifier}, which is outside the folder of the manifest`);
        else if (!existsSync(target)) problems.push(`${entry}: ${shown} imports ${specifier}, which is not there`);
        else pending.push(target);
      }
    }

    const bytes = reached.reduce((total, file) => total + statSync(file).size, 0);
    if (bytes > limit) problems.push(`${entry}: ${bytes} bytes including imports exceed the limit of ${limit} bytes`);
    dataEntries.push({ entry, files: reached.map(relative).sort(), bytes });
  }
  return { problems: [...new Set(problems)], dataEntries };
}
