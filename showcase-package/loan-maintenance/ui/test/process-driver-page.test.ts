import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProcessDriverPage from '../src/dev-shell/ProcessDriverPage.vue';

const answers = (routes: Record<string, () => Response>) =>
  vi.stubGlobal('fetch', async (request: Request) => {
    const path = new URL(request.url).pathname;
    const answer = routes[path];
    return answer ? answer() : new Response('not found', { status: 404 });
  });

const json = (body: unknown) => () => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });

describe('the page Process driver of the dev shell', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists the states of the driver and brings a case to the chosen one', async () => {
    answers({
      '/wm/loan-maintenance/api/process-driver/states': json(['MODULE_READY']),
      '/wm/loan-maintenance/api/process-driver/advance-to': json({ state: 'MODULE_READY' }),
    });

    const page = mount(ProcessDriverPage, { props: { language: 'en' } });
    await flushPromises();
    expect(page.find('[data-testid=state]').text()).toContain('MODULE_READY');

    await page.find('[data-testid=advance]').trigger('click');
    await flushPromises();
    expect(page.find('[data-testid=reached]').text()).toContain('MODULE_READY');
    expect(page.find('[data-testid=reached]').text()).toContain('nobody has a task to do in this state');
  });

  it('says how to switch the driver on when the module does not answer', async () => {
    answers({});

    const page = mount(ProcessDriverPage, { props: { language: 'en' } });
    await flushPromises();

    expect(page.find('[data-testid=driver-off]').text()).toContain('process-driver.enabled=true');
  });

  it('speaks German when the cockpit says so', async () => {
    answers({ '/wm/loan-maintenance/api/process-driver/states': json(['MODULE_READY']) });

    const page = mount(ProcessDriverPage, { props: { language: 'de' } });
    await flushPromises();

    expect(page.text()).toContain('Prozesstreiber');
    expect(page.text()).toContain('Zustand');
  });
});
