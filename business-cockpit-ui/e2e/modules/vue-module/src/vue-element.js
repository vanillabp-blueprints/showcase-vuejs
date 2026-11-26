import { createApp, h, reactive } from 'vue';
import { defineBcElement } from '@acme/bc-module-kit';

const appsOfShadowRoots = new WeakMap();

/** Defines a web component which draws a Vue component in its shadow root. */
export function defineVueElement(name, Component) {
  defineBcElement(name, {
    mount(shadowRoot, props) {
      const container = document.createElement('div');
      shadowRoot.append(container);
      const state = reactive({ ...props });
      const app = createApp({ render: () => h(Component, state) });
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
}
