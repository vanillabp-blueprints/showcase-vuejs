import { expect, test, type Page } from '@playwright/test';
import { THEME_TOKENS } from '@acme/bc-types';
import { answerTheCockpit } from '../../../packages/ui/e2e/cockpitAnswers';
import { serveTheModules } from '../../../packages/ui/e2e/modulesServed';
import { names, PROCESS, REVIEW_TASK, TASK } from '../../modules/vue-module/src/names.js';

const simulator = 'http://127.0.0.1:8084';
const devShell = 'http://127.0.0.1:5175';

// The properties which pass down from the page into the shadow root of a part.
const INHERITED = [
  'color', 'cursor', 'direction', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'line-height',
  'text-align', 'text-transform', 'visibility', 'white-space', 'word-spacing',
];
const LAYOUT = ['display', 'position', 'overflow-x', 'overflow-y'];

interface Measured {
  chain: { name: string; [property: string]: string }[];
  hostInherited: Record<string, string>;
  rootInherited: Record<string, string>;
  hostTokens: Record<string, string>;
  rootTokens: Record<string, string>;
  shadow: { mode: string | undefined; style: boolean };
  stylesheetsReaching: string[];
}

const measure = (page: Page, hostName: string): Promise<Measured> =>
  page.evaluate(
    ([hostName, inherited, layout, tokens]) => {
      const host = document.querySelector(hostName) as HTMLElement;
      const valuesOf = (element: Element, properties: string[]) =>
        Object.fromEntries(properties.map((property) => [property, getComputedStyle(element).getPropertyValue(property).trim()]));
      const chain: Measured['chain'] = [];
      for (let element: Element | null = host; element; ) {
        const own = element as HTMLElement;
        chain.push({ name: own.localName, ...valuesOf(own, layout) });
        const parent: Element | null = element.parentElement;
        element = parent ?? ((element.getRootNode() as ShadowRoot).host ?? null);
      }
      const first = host.shadowRoot!.firstElementChild as HTMLElement;
      // A stylesheet of the page reaches a part only if the shadow root adopts it or the part itself links it.
      const reaching = [...(host.shadowRoot!.adoptedStyleSheets ?? [])].map(() => 'adopted').concat(
        [...host.shadowRoot!.querySelectorAll('link[rel=stylesheet]')].map((link) => (link as HTMLLinkElement).href),
      );
      return {
        chain,
        hostInherited: valuesOf(host, inherited),
        rootInherited: valuesOf(first, inherited),
        hostTokens: valuesOf(host, tokens),
        rootTokens: valuesOf(first, tokens),
        shadow: { mode: host.shadowRoot?.mode, style: !!host.shadowRoot!.querySelector('style') },
        stylesheetsReaching: reaching,
      };
    },
    [hostName, INHERITED, LAYOUT, [...THEME_TOKENS]] as const,
  );

const openInCockpit = async (page: Page, path: string) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await answerTheCockpit(page, []);
  await serveTheModules(page, ['vue-module']);
  // The cockpit reads the user task and the case from the simulator, as it would from its backend.
  await page.route(/\/gui\/api\/v1\/(usertask|workflow)\/[^/?]+(\?.*)?$/, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ response: await route.fetch({ url: `${simulator}/official-api${pathname}` }) });
  });
  await page.goto(path);
};

const openInDevShell = async (page: Page, path: string) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(devShell + path);
};

const compare = async (browser: import('@playwright/test').Browser, cockpitPath: string, devShellPath: string, hostName: string) => {
  const cockpitPage = await (await browser.newContext()).newPage();
  await openInCockpit(cockpitPage, cockpitPath);
  await cockpitPage.locator(hostName).waitFor();
  const devShellPage = await (await browser.newContext()).newPage();
  await openInDevShell(devShellPage, devShellPath);
  await devShellPage.locator(hostName).waitFor();
  return { inCockpit: await measure(cockpitPage, hostName), inDevShell: await measure(devShellPage, hostName) };
};

const parts = [
  { what: 'the body of a user task', host: names.userTask(PROCESS, REVIEW_TASK, 'body'), cockpit: '/tasks/loan-review', devShell: '/tasks/loan-review' },
  { what: 'the actions of a user task', host: names.userTask(PROCESS, REVIEW_TASK, 'actions'), cockpit: '/tasks/loan-review', devShell: '/tasks/loan-review' },
  { what: 'the form of a user task', host: names.userTask(PROCESS, TASK, 'page'), cockpit: '/tasks/loan-approve', devShell: '/tasks/loan-approve' },
  { what: 'the page of a case', host: names.workflow(PROCESS, 'body'), cockpit: '/workflows/loan-1', devShell: '/workflows/loan-1' },
];

for (const { what, host, cockpit, devShell: devShellPath } of parts) {
  test(`DS-018 ${what} sits in the same chain of elements in the dev shell as in the cockpit`, async ({ browser }) => {
    const { inCockpit, inDevShell } = await compare(browser, cockpit, devShellPath, host);
    expect(inDevShell.shadow).toEqual({ mode: 'open', style: true });
    expect(inCockpit.shadow).toEqual(inDevShell.shadow);
    inCockpit.chain.forEach((element, index) => {
      expect(inDevShell.chain[index], `the ancestor ${index} of ${host}, the cockpit has ${element.name}`).toEqual(element);
    });
    expect(inDevShell.chain).toHaveLength(inCockpit.chain.length);
  });

  test(`DS-019 ${what} gets the same inherited styles and theme properties, and no stylesheet of the shell`, async ({ browser }) => {
    const { inCockpit, inDevShell } = await compare(browser, cockpit, devShellPath, host);
    expect(inDevShell.hostInherited, `inherited styles of ${host}`).toEqual(inCockpit.hostInherited);
    expect(inDevShell.rootInherited, `inherited styles of the first element in ${host}`).toEqual(inCockpit.rootInherited);
    expect(inDevShell.hostTokens, `theme properties of ${host}`).toEqual(inCockpit.hostTokens);
    expect(inDevShell.rootTokens, `theme properties of the first element in ${host}`).toEqual(inCockpit.rootTokens);
    expect(inDevShell.stylesheetsReaching).toEqual(inCockpit.stylesheetsReaching);
  });
}
