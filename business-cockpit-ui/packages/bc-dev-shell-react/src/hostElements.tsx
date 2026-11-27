import type { ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { defineBcElement, type BcElementProps } from '@acme/bc-module-kit';
import { answerRequests, type ShellActions } from '@acme/bc-module-host';

export type PartComponent = ComponentType<any>;

const componentOfName = new Map<string, PartComponent>();
let styleOfModule = '';
const rootsOfShadowRoots = new WeakMap<ShadowRoot, Root>();

const draw = (name: string, root: Root, props: BcElementProps) => {
  const Part = componentOfName.get(name)!;
  root.render(<Part {...props} />);
};

const defineHostElement = (name: string) =>
  defineBcElement(name, {
    mount(shadowRoot, props) {
      // The style of the module comes first, as the module's own web component writes it.
      const style = document.createElement('style');
      style.textContent = styleOfModule;
      const container = document.createElement('div');
      shadowRoot.append(style, container);
      const root = createRoot(container);
      rootsOfShadowRoots.set(shadowRoot, root);
      draw(name, root, props);
    },
    update(shadowRoot, props) {
      const root = rootsOfShadowRoots.get(shadowRoot);
      if (root) draw(name, root, props);
    },
    unmount(shadowRoot) {
      // The element may leave the page while React renders, and a root cannot be unmounted then.
      const root = rootsOfShadowRoots.get(shadowRoot);
      if (root) queueMicrotask(() => root.unmount());
      rootsOfShadowRoots.delete(shadowRoot);
    },
  });

/**
 * Creates the web component `name`, which draws the React component `component` in its shadow root,
 * and answers the requests of the part with `actions`.
 * The component comes from the module's source, so the dev server swaps it while the developer types.
 */
export function createPartElement(name: string, component: PartComponent, properties: Record<string, unknown>, actions: ShellActions): HTMLElement {
  componentOfName.set(name, component);
  if (!customElements.get(name)) defineHostElement(name);
  const element = document.createElement(name);
  Object.assign(element, properties);
  answerRequests(element, actions.byName, actions.whenUnknown);
  return element;
}

/** The style text of the module, which every part writes into its shadow root. */
export function setStyleOfModule(style: string): void {
  styleOfModule = style;
}
