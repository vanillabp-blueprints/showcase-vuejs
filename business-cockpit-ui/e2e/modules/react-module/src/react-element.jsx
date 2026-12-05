import { createRoot } from 'react-dom/client';
import { defineBcElement } from '@acme/bc-module-kit';
import { partStyle } from './part-style.js';

const rootsOfShadowRoots = new WeakMap();

/** Defines a web component which draws a React component in its shadow root. */
export function defineReactElement(name, Component) {
  defineBcElement(name, {
    mount(shadowRoot, props) {
      const style = document.createElement('style');
      style.textContent = partStyle;
      const container = document.createElement('div');
      shadowRoot.append(style, container);
      const root = createRoot(container);
      rootsOfShadowRoots.set(shadowRoot, root);
      root.render(<Component {...props} />);
    },
    update(shadowRoot, props) {
      rootsOfShadowRoots.get(shadowRoot)?.render(<Component {...props} />);
    },
    unmount(shadowRoot) {
      rootsOfShadowRoots.get(shadowRoot)?.unmount();
      rootsOfShadowRoots.delete(shadowRoot);
    },
  });
}
