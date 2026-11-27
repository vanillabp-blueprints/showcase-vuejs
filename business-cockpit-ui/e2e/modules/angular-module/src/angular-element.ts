import { ApplicationRef, createComponent, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { defineBcElement, type BcElementProps } from '@acme/bc-module-kit';
import { partStyle } from './part-style';

interface Drawn {
  application: ApplicationRef;
  setInputs: (props: BcElementProps) => void;
}
const drawnInShadowRoots = new WeakMap<ShadowRoot, Drawn>();

/** Defines a web component which draws an Angular component, zoneless, in its shadow root. */
export function defineAngularElement(name: string, component: Type<unknown>, inputs: string[]) {
  defineBcElement(name, {
    mount(shadowRoot, props) {
      const style = document.createElement('style');
      style.textContent = partStyle;
      const container = document.createElement('div');
      shadowRoot.append(style, container);
      createApplication().then((application) => {
        const reference = createComponent(component, { environmentInjector: application.injector, hostElement: container });
        const setInputs = (values: BcElementProps) => {
          for (const input of inputs) reference.setInput(input, values[input]);
        };
        application.attachView(reference.hostView);
        setInputs(props);
        drawnInShadowRoots.set(shadowRoot, { application, setInputs });
      });
    },
    update(shadowRoot, props) {
      drawnInShadowRoots.get(shadowRoot)?.setInputs(props);
    },
    unmount(shadowRoot) {
      drawnInShadowRoots.get(shadowRoot)?.application.destroy();
      drawnInShadowRoots.delete(shadowRoot);
    },
  });
}
