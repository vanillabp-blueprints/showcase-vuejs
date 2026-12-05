import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';

const modulesFolder = join(import.meta.dirname, '../../../e2e/modules');
const contentTypes: Record<string, string> = { '.json': 'application/json', '.js': 'text/javascript' };

export const moduleIds = ['react-module', 'vue-module', 'angular-module'];

export const registryEntryOf = (id: string) => ({ id, version: 1, uri: `/wm/${id}/` });

// The built test modules are served as the simulator will serve them, below /wm/<id>/.
// `registered` are the modules in the answer of GET /workflow-module, `late` those only GET /workflow-module/<id> knows.
export const serveTheModules = async (page: Page | BrowserContext, registered: string[] = moduleIds, late: string[] = []) => {
  const asked: string[] = [];
  const registryAsked: string[] = [];
  await page.route('**/gui/api/v1/workflow-module', (route) => {
    registryAsked.push('all');
    return route.fulfill({ json: { modules: registered.map(registryEntryOf) } });
  });
  await page.route('**/gui/api/v1/workflow-module/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1)!;
    registryAsked.push(id);
    return late.includes(id) ? route.fulfill({ json: registryEntryOf(id) }) : route.fulfill({ status: 404, json: {} });
  });
  await page.route('**/wm/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/wm/', '');
    asked.push(path);
    const [moduleId, ...file] = path.split('/');
    return route.fulfill({
      body: readFileSync(join(modulesFolder, moduleId, 'dist', ...file)),
      contentType: contentTypes[extname(path)] ?? 'text/plain',
    });
  });
  return { asked, registryAsked };
};
