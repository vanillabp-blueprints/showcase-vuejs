import { createApp, h, reactive } from 'vue';
import { defineBcElement } from '@acme/bc-module-kit';
import { partStyle } from './part-style.js';

const appsOfShadowRoots = new WeakMap();

/** Defines a web component which draws a Vue component in its shadow root. */
export function defineVueElement(name, Component) {
  defineBcElement(name, {
    mount(shadowRoot, props) {
      // A <style> block of a component would land in the page, so the style of the module is written here, in front of the component.
      const style = document.createElement('style');
      style.textContent = partStyle;
      const container = document.createElement('div');
      shadowRoot.append(style, container);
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
