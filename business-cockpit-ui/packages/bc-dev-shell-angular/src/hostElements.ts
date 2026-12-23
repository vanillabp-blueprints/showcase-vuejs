import { ApplicationRef, createComponent, reflectComponentType, type ComponentRef, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { defineBcElement, type BcElementProps } from '@acme/bc-module-kit';
import { answerRequests, type ShellActions } from '@acme/bc-module-host';

export type PartComponent = Type<unknown>;

interface Drawn {
  props: BcElementProps;
  application?: ApplicationRef;
  reference?: ComponentRef<unknown>;
  destroyed: boolean;
}

const componentOfName = new Map<string, PartComponent>();
let styleOfModule = '';
const drawnInShadowRoots = new WeakMap<ShadowRoot, Drawn>();

// Only what the component declares as input is set; the part may take less than the cockpit hands over.
const setInputs = ({ reference, props }: Drawn, name: string) => {
  const declared = reflectComponentType(componentOfName.get(name)!)?.inputs ?? [];
  for (const { propName } of declared) if (propName in props) reference!.setInput(propName, props[propName]);
};

const defineHostElement = (name: string) =>
  defineBcElement(name, {
    mount(shadowRoot, props) {
      // The style of the module comes first, as the module's own web component writes it.
      const style = document.createElement('style');
      style.textContent = styleOfModule;
      // The host element is in the shadow root before the component is created, so Angular writes the component's styles into it.
      // Angular does so from version 22 on; older versions write them into the head of the page, where they do not reach the part.
      const container = document.createElement('div');
      shadowRoot.append(style, container);
      const drawn: Drawn = { props, destroyed: false };
      drawnInShadowRoots.set(shadowRoot, drawn);
      createApplication().then((application) => {
        if (drawn.destroyed) return application.destroy();
        drawn.application = application;
        drawn.reference = createComponent(componentOfName.get(name)!, { environmentInjector: application.injector, hostElement: container });
        application.attachView(drawn.reference.hostView);
        setInputs(drawn, name);
      });
    },
    update(shadowRoot, props) {
      const drawn = drawnInShadowRoots.get(shadowRoot);
      if (!drawn) return;
      drawn.props = props;
      if (drawn.reference) setInputs(drawn, name);
    },
    unmount(shadowRoot) {
      const drawn = drawnInShadowRoots.get(shadowRoot);
      if (drawn) {
        drawn.destroyed = true;
        drawn.application?.destroy();
      }
      drawnInShadowRoots.delete(shadowRoot);
    },
  });

/**
 * Creates the web component `name`, which draws the Angular component `component`, zoneless, in its shadow root,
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
