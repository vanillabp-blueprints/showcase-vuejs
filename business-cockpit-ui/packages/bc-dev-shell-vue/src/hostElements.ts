import { createApp, h, reactive, type App, type Component } from 'vue';
import { defineBcElement, ERROR_CODES, REQUEST_EVENT, RESPONSE_EVENT, type BcRequest } from '@acme/bc-module-kit';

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

// A request of a part for the cockpit is answered by a refusal that names the action, so the developer sees what the dev shell cannot do yet.
const refuseRequests = (element: HTMLElement) =>
  element.addEventListener(REQUEST_EVENT, (event) => {
    const { requestId, action } = (event as CustomEvent<BcRequest>).detail;
    const error = { code: ERROR_CODES.UNKNOWN_ACTION, message: `The dev shell does not do the action "${action}".` };
    element.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: { requestId, ok: false, error } }));
  });

/**
 * Creates the web component `name`, which draws the Vue component `component` in its shadow root.
 * The component comes from the module's source, so the dev server swaps it while the developer types.
 */
export function createPartElement(name: string, component: Component, properties: Record<string, unknown>): HTMLElement {
  componentOfName.set(name, component);
  if (!customElements.get(name)) defineHostElement(name);
  const element = document.createElement(name);
  Object.assign(element, properties);
  refuseRequests(element);
  return element;
}
