import { prefixWithHyphenOf, whyNameIsRefused } from './elementNames.ts';
import {
  AREA_ALL,
  EXPORT_NAMES,
  entryUrl,
  readManifest,
  MANIFEST_FILE_NAME,
  type BcManifest,
  type BcPageParts,
} from '@acme/bc-module-kit';

export * from '@acme/bc-module-kit';
export { prefixWithHyphenOf, whyNameIsRefused } from './elementNames.ts';
export { answerRequests, type ActionHandler, type Actions, type UnknownActionHandler } from './answer.ts';
export { createPageBus } from './pageBus.ts';
export { propertiesOfPart, type PartContext, type PartKind } from './partProperties.ts';

/** The areas of the page of a user task and of a case in this cockpit, besides `all`. */
export const PAGE_AREAS: readonly string[] = Object.freeze(['body', 'information', 'actions']);

export type HostErrorCode =
  | 'MANIFEST_FAILED'
  | 'ENTRY_FAILED'
  | 'WRONG_ELEMENT_NAME'
  | 'ALREADY_DEFINED'
  | 'ELEMENT_NOT_DEFINED'
  | 'ELEMENT_FAILED';

/** Where a failure happened: the entry and the web component are known once a part is drawn. */
export interface HostErrorPlace {
  entry?: string;
  element?: string;
  /** The prefix a refused name has to start with. */
  prefix?: string;
}

export class BcHostError extends Error {
  readonly code: HostErrorCode;
  readonly workflowModuleId: string;
  readonly entry?: string;
  readonly element?: string;
  readonly prefix?: string;

  constructor(code: HostErrorCode, workflowModuleId: string, message: string, place: HostErrorPlace = {}) {
    super(`Workflow module "${workflowModuleId}": ${message}`);
    this.code = code;
    this.workflowModuleId = workflowModuleId;
    this.entry = place.entry;
    this.element = place.element;
    this.prefix = place.prefix;
  }
}

export interface ModuleHostOptions {
  /** Reads a text from an address, `undefined` when there is none (404). Defaults to `fetch`, without a cache. */
  readText?: (url: string) => Promise<string | undefined>;
  /** Loads an ES module. Defaults to `import()`. */
  importModule?: (url: string) => Promise<Record<string, unknown>>;
  /** The areas this cockpit draws. Defaults to `PAGE_AREAS`. */
  areas?: readonly string[];
  /** How long a web component may take to be defined once its visual entry is loaded, in milliseconds. Defaults to 10 seconds. */
  definedWithin?: number;
  /** How old the manifest of a module may be before it is read again, in milliseconds. Defaults to `MANIFEST_RECHECK_MS`. */
  manifestRecheckMs?: number;
  /** Called when the manifest of a module names another build than the one the host holds. */
  onNewBuild?: (workflowModuleId: string, manifest: BcManifest, previous: BcManifest) => void;
}

const DEFINED_WITHIN_DEFAULT = 10_000;

/** After this time the manifest of a module is read again before a part of the module is asked. */
export const MANIFEST_RECHECK_MS = 60_000;

type ManifestRead = { promise: Promise<BcManifest>; readAt: number };

/** The web components of a part, by area. */
export type DrawnAreas = { [area: string]: HTMLElement };

const readFromNetwork = async (url: string): Promise<string | undefined> => {
  const response = await fetch(url, { cache: 'no-cache' });
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error(`${url} answers ${response.status}`);
  return response.text();
};

// What a module without a manifest has: no entries, so no parts.
const NO_MANIFEST: BcManifest = Object.freeze({ manifestVersion: 1, entries: Object.freeze({}) });

const isNewBuild = (manifest: BcManifest, previous: BcManifest): boolean => {
  if (manifest.buildVersion !== previous.buildVersion || manifest.buildTimestamp !== previous.buildTimestamp) return true;
  return JSON.stringify(manifest.entries) !== JSON.stringify(previous.entries);
};

const importFromNetwork = (url: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ url);

/**
 * The registry and the loader of the workflow modules of a cockpit. The three steps are ask (the
 * data entry names the part), load (the visual entry defines its web components) and draw.
 */
export function createModuleHost(options: ModuleHostOptions = {}) {
  const readText = options.readText ?? readFromNetwork;
  const importModule = options.importModule ?? importFromNetwork;
  const areasOfCockpit = options.areas ?? PAGE_AREAS;
  const definedWithin = options.definedWithin ?? DEFINED_WITHIN_DEFAULT;
  const manifestUrls = new Map<string, string>();
  const manifestRecheckMs = options.manifestRecheckMs ?? MANIFEST_RECHECK_MS;
  const manifests = new Map<string, ManifestRead>();
  const onNewBuild = options.onNewBuild;
  const modulesWithoutManifest = new Set<string>();
  const loadedEntries = new Map<string, Promise<Record<string, unknown>>>();
  // The files which defined web components, by name; and the names a new build left without their file.
  const fileOfName = new Map<string, { workflowModuleId: string; url: string }>();
  const namesOfEarlierBuild = new Set<string>();
  const failedImports = new Map<string, number>();

  const manifestUrlOf = (workflowModuleId: string) => {
    const url = manifestUrls.get(workflowModuleId);
    if (url === undefined) throw new Error(`The workflow module "${workflowModuleId}" is not registered.`);
    return url;
  };

  const readManifestOf = (workflowModuleId: string): Promise<BcManifest> => {
    const url = manifestUrlOf(workflowModuleId);
    return readText(url).then((text) => {
      if (text !== undefined) return readManifest(text);
      modulesWithoutManifest.add(workflowModuleId);
      return NO_MANIFEST;
    }).catch((error: Error) => {
      throw new BcHostError('MANIFEST_FAILED', workflowModuleId, `its manifest ${url} cannot be used: ${error.message}`);
    });
  };

  const folderOf = (workflowModuleId: string) => new URL('.', manifestUrlOf(workflowModuleId)).href;

  // A new build drops what was loaded from the old one. Its web components stay defined, but a name whose file is gone must not be answered again.
  const dropBuild = (workflowModuleId: string, manifest: BcManifest, previous: BcManifest) => {
    const urlsOfBuild = new Set(Object.keys(manifest.entries).map((entry) => entryUrl(manifest, entry, manifestUrlOf(workflowModuleId))));
    for (const url of [...loadedEntries.keys()]) if (url.startsWith(folderOf(workflowModuleId))) loadedEntries.delete(url);
    for (const [name, defined] of fileOfName) {
      if (defined.workflowModuleId === workflowModuleId && !urlsOfBuild.has(defined.url)) namesOfEarlierBuild.add(name);
    }
    queueMicrotask(() => onNewBuild?.(workflowModuleId, manifest, previous));
  };

  // The manifest is read when it is first needed, and again once the last read is older than the recheck time.
  // A failed first read is forgotten; a failed recheck goes on with the manifest in hand and is tried at the next ask.
  const manifestOf = (workflowModuleId: string): Promise<BcManifest> => {
    const known = manifests.get(workflowModuleId);
    if (known && (modulesWithoutManifest.has(workflowModuleId) || Date.now() - known.readAt <= manifestRecheckMs)) return known.promise;
    const read = readManifestOf(workflowModuleId);
    if (known === undefined) {
      manifests.set(workflowModuleId, { promise: read, readAt: Date.now() });
      read.catch(() => {
        if (manifests.get(workflowModuleId)?.promise === read) manifests.delete(workflowModuleId);
      });
      return read;
    }
    const recheck = Promise.all([read, known.promise]).then(
      ([manifest, previous]) => {
        if (isNewBuild(manifest, previous)) dropBuild(workflowModuleId, manifest, previous);
        return manifest;
      },
      () => {
        manifests.set(workflowModuleId, known);
        return known.promise;
      },
    );
    manifests.set(workflowModuleId, { promise: recheck, readAt: Date.now() });
    return recheck;
  };

  const loadEntry = async (workflowModuleId: string, entry: string) => {
    const manifest = await manifestOf(workflowModuleId);
    const url = entryUrl(manifest, entry, manifestUrlOf(workflowModuleId));
    if (url === undefined) return undefined;
    if (!loadedEntries.has(url)) {
      // Chromium keeps a failed import() of an address for the life of the page, so a retry asks for another address of the same file.
      const failures = failedImports.get(url) ?? 0;
      loadedEntries.set(
        url,
        importModule(failures === 0 ? url : `${url}?retry=${failures}`).catch((error: Error) => {
          // A retry reads the manifest again as well: the module may have been deployed again meanwhile.
          loadedEntries.delete(url);
          failedImports.set(url, failures + 1);
          manifests.delete(workflowModuleId);
          throw new BcHostError('ENTRY_FAILED', workflowModuleId, `the entry ${entry} (${url}) fails to load: ${error.message}`);
        }),
      );
    }
    return { url, exports: await loadedEntries.get(url)! };
  };

  /** The web components to draw: the areas this cockpit knows, otherwise `all`, otherwise none. */
  const chooseAreas = (element: BcPageParts['element']): { [area: string]: string } | undefined => {
    if (typeof element === 'string') return { [AREA_ALL]: element };
    const known = areasOfCockpit.filter((area) => Object.hasOwn(element, area));
    if (known.length > 0) return Object.fromEntries(known.map((area) => [area, element[area]]));
    return Object.hasOwn(element, AREA_ALL) ? { [AREA_ALL]: element[AREA_ALL] } : undefined;
  };

  /** Resolves once the browser defines the web component, and fails when that takes longer than the limit. */
  const waitUntilDefined = async (workflowModuleId: string, entry: string, name: string): Promise<void> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = new BcHostError(
          'ELEMENT_NOT_DEFINED',
          workflowModuleId,
          `the entry ${entry} does not define the web component "${name}" within ${definedWithin / 1000} seconds.`,
          { entry, element: name },
        );
        console.error(error.message);
        reject(error);
      }, definedWithin);
    });
    try {
      await Promise.race([customElements.whenDefined(name), tooLate]);
    } finally {
      clearTimeout(timer);
    }
  };

  const createElementOf = (workflowModuleId: string, entry: string, name: string): HTMLElement => {
    try {
      return document.createElement(name);
    } catch (error) {
      const failure = new BcHostError('ELEMENT_FAILED', workflowModuleId, `the web component "${name}" of the entry ${entry} cannot be created: ${(error as Error).message}`, { entry, element: name });
      console.error(failure.message);
      throw failure;
    }
  };

  /** An earlier build of the module defined the name and the browser cannot define it again: the page has to be reloaded. */
  const alreadyDefined = (workflowModuleId: string, entry: string, name: string): BcHostError => {
    const error = new BcHostError(
      'ALREADY_DEFINED',
      workflowModuleId,
      `the web component "${name}" was defined by an earlier build of the module in this page; reload the page to show the new build.`,
      { entry, element: name },
    );
    console.error(error.message);
    return error;
  };

  /** The web components to draw, after the check of their names; a refused name is reported and nothing is loaded. */
  const acceptedNames = (workflowModuleId: string, parts: BcPageParts) => {
    const names = chooseAreas(parts.element);
    if (names === undefined) return undefined;
    const prefix = prefixWithHyphenOf(workflowModuleId);
    const prefixesOfOthers = [...manifestUrls.keys()].filter((id) => id !== workflowModuleId).map(prefixWithHyphenOf);
    for (const name of Object.values(names)) {
      const why = whyNameIsRefused(name, prefix, prefixesOfOthers);
      if (why === undefined) {
        if (namesOfEarlierBuild.has(name)) throw alreadyDefined(workflowModuleId, parts.entry, name);
        continue;
      }
      const error = new BcHostError('WRONG_ELEMENT_NAME', workflowModuleId, `${why} A name of this module has to start with "${prefix}".`, { entry: parts.entry, element: name, prefix });
      console.error(error.message);
      throw error;
    }
    return names;
  };

  const warnAboutSamePrefix = (workflowModuleId: string) => {
    const prefix = prefixWithHyphenOf(workflowModuleId);
    for (const other of manifestUrls.keys()) {
      if (other !== workflowModuleId && prefixWithHyphenOf(other) === prefix) {
        console.warn(`The workflow modules "${workflowModuleId}" and "${other}" have the same prefix "${prefix}" for their web components.`);
      }
    }
  };

  const createElements = (workflowModuleId: string, entry: string, names: { [area: string]: string }): DrawnAreas => {
    const drawn: DrawnAreas = {};
    for (const [area, name] of Object.entries(names)) drawn[area] = createElementOf(workflowModuleId, entry, name);
    return drawn;
  };

  return {
    /** Tells the host where a module serves its manifest: the folder of `bc-manifest.json`, absolute or relative to the page. */
    register(workflowModuleId: string, baseUrl: string) {
      const folder = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`, globalThis.location?.href);
      manifestUrls.set(workflowModuleId, new URL(MANIFEST_FILE_NAME, folder).href);
      manifests.delete(workflowModuleId);
      warnAboutSamePrefix(workflowModuleId);
    },

    /** Whether the host knows where the module serves its manifest. */
    isRegistered: (workflowModuleId: string) => manifestUrls.has(workflowModuleId),

    /** The ids of the modules the host knows. */
    registeredIds: (): string[] => [...manifestUrls.keys()],

    /** Step one. Calls the function a data entry exports; `undefined` when the module has no such entry. */
    async ask(workflowModuleId: string, entry: keyof typeof EXPORT_NAMES, ...args: unknown[]) {
      const loaded = await loadEntry(workflowModuleId, entry);
      if (loaded === undefined) return undefined;
      const exportName = EXPORT_NAMES[entry];
      const exported = loaded.exports[exportName];
      if (typeof exported !== 'function') {
        console.error(`Workflow module "${workflowModuleId}": the entry ${entry} exports no function "${exportName}".`);
        return undefined;
      }
      return exported(...args);
    },

    /**
     * Step one for an extension point outside the lists, the page of a user task and the page of a
     * case: asks every registered module. A module whose manifest does not name the entry, or
     * whose function answers `undefined`, adds nothing and causes no message; the others go on
     * when one fails.
     */
    async askAll(entry: keyof typeof EXPORT_NAMES, ...args: unknown[]): Promise<{ workflowModuleId: string; answer: unknown }[]> {
      const answers = await Promise.all(
        [...manifestUrls.keys()].map(async (workflowModuleId) => {
          try {
            return { workflowModuleId, answer: await this.ask(workflowModuleId, entry, ...args) };
          } catch (error) {
            console.error((error as Error).message);
            return { workflowModuleId, answer: undefined };
          }
        }),
      );
      return answers.filter(({ answer }) => answer !== undefined);
    },

    /**
     * Whether `drawAtOnce` can draw the part: nothing to load, because every web component it names is defined already.
     * Throws for a name the cockpit refuses.
     */
    canDrawAtOnce(workflowModuleId: string, parts: BcPageParts): boolean {
      const names = acceptedNames(workflowModuleId, parts);
      return names === undefined || Object.values(names).every((name) => customElements.get(name));
    },

    /** Step three alone, without `import()` and without waiting. Use it when `canDrawAtOnce` says yes. */
    drawAtOnce(workflowModuleId: string, parts: BcPageParts): DrawnAreas | undefined {
      const names = acceptedNames(workflowModuleId, parts);
      return names && createElements(workflowModuleId, parts.entry, names);
    },

    /**
     * Steps two and three. Loads the visual entry and makes one web component per area to draw.
     * Answers `undefined` when there is nothing to draw: no area of this cockpit and no `all`, or an entry the module does not have.
     */
    async draw(workflowModuleId: string, parts: BcPageParts): Promise<DrawnAreas | undefined> {
      const names = acceptedNames(workflowModuleId, parts);
      if (names === undefined) return undefined;
      if (!Object.values(names).every((name) => customElements.get(name))) {
        const loaded = await loadEntry(workflowModuleId, parts.entry);
        if (loaded === undefined) return undefined;
        await Promise.all(Object.values(names).map((name) => waitUntilDefined(workflowModuleId, parts.entry, name)));
        for (const name of Object.values(names)) fileOfName.set(name, { workflowModuleId, url: loaded.url });
      }
      return createElements(workflowModuleId, parts.entry, names);
    },
  };
}
export * from './devShell/index.ts';
