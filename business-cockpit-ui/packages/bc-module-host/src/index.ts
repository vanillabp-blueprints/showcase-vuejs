import {
  AREA_ALL,
  EXPORT_NAMES,
  elementPrefix,
  entryUrl,
  readManifest,
  MANIFEST_FILE_NAME,
  type BcManifest,
  type BcPageParts,
} from '@acme/bc-module-kit';

export * from '@acme/bc-module-kit';
export { answerRequests, type ActionHandler, type Actions } from './answer.ts';

/** The areas of the page of a user task and of a case in this cockpit, besides `all`. */
export const PAGE_AREAS: readonly string[] = Object.freeze(['body', 'information', 'actions']);

export type HostErrorCode = 'MANIFEST_FAILED' | 'ENTRY_FAILED' | 'WRONG_ELEMENT_NAME' | 'ELEMENT_NOT_DEFINED';

export class BcHostError extends Error {
  readonly code: HostErrorCode;
  readonly workflowModuleId: string;

  constructor(code: HostErrorCode, workflowModuleId: string, message: string) {
    super(`Workflow module "${workflowModuleId}": ${message}`);
    this.code = code;
    this.workflowModuleId = workflowModuleId;
  }
}

export interface ModuleHostOptions {
  /** Reads a text from an address. Defaults to `fetch`, without a cache. */
  readText?: (url: string) => Promise<string>;
  /** Loads an ES module. Defaults to `import()`. */
  importModule?: (url: string) => Promise<Record<string, unknown>>;
  /** The areas this cockpit draws. Defaults to `PAGE_AREAS`. */
  areas?: readonly string[];
}

/** The web components of a part, by area. */
export type DrawnAreas = { [area: string]: HTMLElement };

const readFromNetwork = async (url: string): Promise<string> => {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url} answers ${response.status}`);
  return response.text();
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
  const manifestUrls = new Map<string, string>();
  const manifests = new Map<string, Promise<BcManifest>>();
  const loadedEntries = new Map<string, Promise<Record<string, unknown>>>();

  const manifestUrlOf = (workflowModuleId: string) => {
    const url = manifestUrls.get(workflowModuleId);
    if (url === undefined) throw new Error(`The workflow module "${workflowModuleId}" is not registered.`);
    return url;
  };

  const manifestOf = (workflowModuleId: string) => {
    const known = manifests.get(workflowModuleId);
    if (known) return known;
    const url = manifestUrlOf(workflowModuleId);
    const read = readText(url).then(readManifest).catch((error: Error) => {
      manifests.delete(workflowModuleId);
      throw new BcHostError('MANIFEST_FAILED', workflowModuleId, `its manifest ${url} cannot be used: ${error.message}`);
    });
    manifests.set(workflowModuleId, read);
    return read;
  };

  const loadEntry = async (workflowModuleId: string, entry: string) => {
    const manifest = await manifestOf(workflowModuleId);
    const url = entryUrl(manifest, entry, manifestUrlOf(workflowModuleId));
    if (url === undefined) return undefined;
    if (!loadedEntries.has(url)) {
      loadedEntries.set(
        url,
        importModule(url).catch((error: Error) => {
          loadedEntries.delete(url);
          throw new BcHostError('ENTRY_FAILED', workflowModuleId, `the entry ${entry} (${url}) fails to load: ${error.message}`);
        }),
      );
    }
    return loadedEntries.get(url);
  };

  /** The web components to draw: the areas this cockpit knows, otherwise `all`, otherwise none. */
  const chooseAreas = (element: BcPageParts['element']): { [area: string]: string } | undefined => {
    if (typeof element === 'string') return { [AREA_ALL]: element };
    const known = areasOfCockpit.filter((area) => Object.hasOwn(element, area));
    if (known.length > 0) return Object.fromEntries(known.map((area) => [area, element[area]]));
    return Object.hasOwn(element, AREA_ALL) ? { [AREA_ALL]: element[AREA_ALL] } : undefined;
  };

  return {
    /** Tells the host where a module serves its manifest: the folder of `bc-manifest.json`, absolute or relative to the page. */
    register(workflowModuleId: string, baseUrl: string) {
      const folder = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`, globalThis.location?.href);
      manifestUrls.set(workflowModuleId, new URL(MANIFEST_FILE_NAME, folder).href);
      manifests.delete(workflowModuleId);
    },

    /** Whether the host knows where the module serves its manifest. */
    isRegistered: (workflowModuleId: string) => manifestUrls.has(workflowModuleId),

    /** Step one. Calls the function a data entry exports; `undefined` when the module has no such entry. */
    async ask(workflowModuleId: string, entry: keyof typeof EXPORT_NAMES, ...args: unknown[]) {
      const loaded = await loadEntry(workflowModuleId, entry);
      if (loaded === undefined) return undefined;
      const exportName = EXPORT_NAMES[entry];
      const exported = loaded[exportName];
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

    /** Steps two and three. Loads the visual entry and makes one web component per area to draw. */
    async draw(workflowModuleId: string, parts: BcPageParts): Promise<DrawnAreas | undefined> {
      const names = chooseAreas(parts.element);
      if (names === undefined) return undefined;
      const prefix = `${elementPrefix(workflowModuleId)}-`;
      for (const name of Object.values(names)) {
        if (!name.startsWith(prefix)) {
          throw new BcHostError('WRONG_ELEMENT_NAME', workflowModuleId, `the web component "${name}" does not start with "${prefix}".`);
        }
      }
      await loadEntry(workflowModuleId, parts.entry);
      const drawn: DrawnAreas = {};
      for (const [area, name] of Object.entries(names)) {
        if (!customElements.get(name)) {
          throw new BcHostError('ELEMENT_NOT_DEFINED', workflowModuleId, `the entry ${parts.entry} does not define the web component "${name}".`);
        }
        drawn[area] = document.createElement(name);
      }
      return drawn;
    },
  };
}
