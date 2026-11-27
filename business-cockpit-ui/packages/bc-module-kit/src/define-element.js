/**
 * `defineBcElement` registers the web component of one part. The module supplies up to three
 * plain functions; the shadow root, the properties and the request protocol are handled here.
 *
 * @module @acme/bc-module-kit/define-element
 */

import {
  closeDialog, openDialog, receiveMessage, rejectOpenRequests, requestFromCockpit,
  sendTo, showNotification, toBcUserTask, toBcWorkflow,
} from './protocol.js';

/** Properties the cockpit may set on any part. */
export const HOST_PROPERTIES = Object.freeze([
  'userTask', 'workflow', 'area', 'language', 'currentUser', 'workflowModule', 'data',
]);

const duplicateNameMessage = (name) =>
  `A web component named "${name}" exists already. Take names from createElementNames: they carry the prefix of the module and the id of the build. ` +
  'Two BPMN ids that differ only in letter case or in characters such as _ and . lead to one name, so rename one of them.';

/**
 * Registers a custom element under `name`.
 *
 * - When it joins the page it gets an open shadow root, and `mount(root, props)` runs once.
 * - When the cockpit changes properties, `update(root, props)` runs once for all changes made in the same tick.
 * - When it leaves the page, open requests fail with DISCONNECTED, message subscriptions end and `unmount(root)` runs.
 *
 * @param {string} name build it with `createElementNames`
 * @param {import('./index.js').BcElementFunctions} functions
 * @param {{ properties?: string[] }} [options] more properties to accept, for an extension point of this cockpit
 * @returns {CustomElementConstructor}
 */
export function defineBcElement(name, functions, options = {}) {
  const { mount, update, unmount } = functions;
  if (typeof globalThis.customElements === 'undefined') {
    throw new Error('defineBcElement works in a browser only; there is no customElements here');
  }
  if (customElements.get(name)) throw new Error(duplicateNameMessage(name));

  const accepted = [...HOST_PROPERTIES, ...(options.properties ?? [])];

  class BcElement extends HTMLElement {
    #store = {};
    #subscriptions = [];
    #active = false;
    #flushScheduled = false;

    constructor() {
      super();
      // A property assigned before the element was upgraded sits on the instance and shadows the accessor; move it into the store.
      for (const property of accepted.filter((key) => Object.hasOwn(this, key))) {
        this.#store[property] = this[property];
        delete this[property];
      }
    }

    bcGet(property) {
      return this.#store[property];
    }

    bcSet(property, value) {
      this.#store[property] = value;
      this.#scheduleUpdate();
    }

    connectedCallback() {
      const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
      if (this.#active) return;
      this.#active = true;
      mount(root, this.#buildProps());
    }

    disconnectedCallback() {
      if (!this.#active) return;
      this.#active = false;
      rejectOpenRequests(this);
      this.#subscriptions.splice(0).forEach((subscription) => subscription.unsubscribe().catch(() => undefined));
      unmount?.(this.shadowRoot);
    }

    #scheduleUpdate() {
      if (!this.#active || this.#flushScheduled) return;
      this.#flushScheduled = true;
      queueMicrotask(() => {
        this.#flushScheduled = false;
        if (this.#active) update?.(this.shadowRoot, this.#buildProps());
      });
    }

    #buildProps() {
      // Every subscription made through the props is remembered, to end it when the element leaves.
      const subscribe = (handler) => {
        const subscription = receiveMessage(this, handler);
        this.#subscriptions.push(subscription);
        return subscription;
      };
      const values = { ...this.#store };
      if (values.userTask) values.userTask = { ...toBcUserTask(this, values.userTask), receiveMessage: subscribe };
      if (values.workflow) values.workflow = { ...toBcWorkflow(this, values.workflow), receiveMessage: subscribe };
      return {
        ...values,
        element: this,
        showNotification: (notification) => showNotification(this, notification),
        openDialog: (dialog, data) => openDialog(this, dialog, data),
        closeDialog: (result) => closeDialog(this, result),
        sendTo: (target, message) => sendTo(this, target, message),
        receiveMessage: subscribe,
        request: (action, args, timeoutMs) =>
          requestFromCockpit(this, action, args, timeoutMs),
      };
    }
  }

  for (const property of accepted) {
    Object.defineProperty(BcElement.prototype, property, {
      configurable: true,
      enumerable: true,
      get() { return this.bcGet(property); },
      set(value) { this.bcSet(property, value); },
    });
  }

  customElements.define(name, BcElement);
  return BcElement;
}
