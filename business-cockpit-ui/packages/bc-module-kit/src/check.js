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
  const parts = /^\s*(\d+(?:\.\d+)?)\s*(b|kb|k|mb|m)?\s*$/i.exec(value);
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

const BEFORE_KEYWORD = String.raw`(?:^|[^.\w$])`;
const QUOTED = String.raw`["']([^"'\n]+)["']`;
const STATIC_IMPORT = new RegExp(`${BEFORE_KEYWORD}(?:import|export)\\s*(?:[\\w$*{}\\s,]*?\\s*from\\s*)?${QUOTED}`, 'g');
const DYNAMIC_IMPORT = /(?:^|[^.\w$])import\s*\(\s*["']([^"'\n]+)["']\s*\)/g;

/**
 * Collects the module specifiers of static imports and of dynamic imports with a literal string.
 *
 * @param {string} source
 * @returns {string[]}
 */
export function importsOf(source) {
  return [...new Set([STATIC_IMPORT, DYNAMIC_IMPORT].flatMap((pattern) => [...source.matchAll(pattern)].map(([, specifier]) => specifier)))];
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
