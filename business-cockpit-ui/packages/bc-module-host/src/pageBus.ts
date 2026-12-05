import { AREA_ALL, ERROR_CODES, MESSAGE_EVENT } from '@acme/bc-module-kit';
import type { Actions } from './answer.ts';

type Message = { from: string; message: unknown };

/** An error which the answer of a request carries under this code. */
export class BusError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * The messages between the areas of one page. Every area joins with its element; `actions` are the
 * three `page.*` actions every element of the page may ask for. A message to an area which has not
 * subscribed yet is kept, in order, and delivered once it subscribes.
 */
export function createPageBus() {
  const areaOf = new Map<HTMLElement, string>();
  const subscriptions = new Map<string, { area: string; element: HTMLElement }>();
  const kept = new Map<string, Message[]>();
  let lastId = 0;

  const elementOf = (area: string) => [...areaOf].find(([, name]) => name === area)?.[0];
  const subscriptionOf = (area: string) => [...subscriptions].find(([, one]) => one.area === area);
  const areaOfSender = (element: HTMLElement) => areaOf.get(element) ?? AREA_ALL;

  const deliver = (subscriptionId: string, element: HTMLElement, { from, message }: Message) =>
    element.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: { subscriptionId, from, message } }));

  const actions: Actions = {
    'page.sendTo': (args, sender) => {
      const target = String(args.target);
      if (!elementOf(target)) {
        throw new BusError(ERROR_CODES.NO_TARGET, `The page has no web component for the area "${target}".`);
      }
      const message = { from: areaOfSender(sender), message: args.message };
      const subscription = subscriptionOf(target);
      if (subscription) deliver(subscription[0], subscription[1].element, message);
      else kept.set(target, [...(kept.get(target) ?? []), message]);
    },

    'page.subscribe': (_args, element) => {
      const area = areaOfSender(element);
      const subscriptionId = `subscription-${++lastId}`;
      subscriptions.set(subscriptionId, { area, element });
      // After the answer, so that the part knows its subscription id when the first message comes.
      const waiting = kept.get(area) ?? [];
      kept.delete(area);
      setTimeout(() => waiting.forEach((message) => deliver(subscriptionId, element, message)));
      return { subscriptionId };
    },

    'page.unsubscribe': (args) => {
      subscriptions.delete(String(args.subscriptionId));
    },
  };

  return {
    actions,
    join: (area: string, element: HTMLElement) => void areaOf.set(element, area),
    /** The element leaves the page: its subscriptions end. */
    leave: (element: HTMLElement) => {
      areaOf.delete(element);
      for (const [id, one] of subscriptions) if (one.element === element) subscriptions.delete(id);
    },
    /** The page is left: nothing is kept. */
    clear: () => {
      areaOf.clear();
      subscriptions.clear();
      kept.clear();
    },
  };
}
