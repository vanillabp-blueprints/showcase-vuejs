import { createApp, h, reactive, type App, type Component } from 'vue';
import { defineBcElement } from '@acme/bc-module-kit';
import { answerRequests } from '@acme/bc-module-host';
import type { ShellActions } from './shellActions.js';

const componentOfName = new Map<string, Component>();
const appsOfShadowRoots = new WeakMap<ShadowRoot, { app: App; state: Record<string, unknown> }>();

const defineHostElement = (name: string) =>
  defineBcElement(name, {
    mount(shadowRoot, props) {
      const container = document.createElement('div');
      shadowRoot.append(container);
      const state = reactive({ ...props });
      const app = createApp({ render: () => h(componentOfName.get(name)!, state) });
      app.mount(container);
      appsOfShadowRoots.set(shadowRoot, { app, state });
    },
    update(shadowRoot, props) {
      Object.assign(appsOfShadowRoots.get(shadowRoot)?.state ?? {}, props);
    },
    unmount(shadowRoot) {
      appsOfShadowRoots.get(shadowRoot)?.app.unmount();
      appsOfShadowRoots.delete(shadowRoot);
    },
  });

/**
 * Creates the web component `name`, which draws the Vue component `component` in its shadow root,
 * and answers the requests of the part with `actions`.
 * The component comes from the module's source, so the dev server swaps it while the developer types.
 */
export function createPartElement(name: string, component: Component, properties: Record<string, unknown>, actions: ShellActions): HTMLElement {
  componentOfName.set(name, component);
  if (!customElements.get(name)) defineHostElement(name);
  const element = document.createElement(name);
  Object.assign(element, properties);
  answerRequests(element, actions.byName, actions.whenUnknown);
  return element;
}
