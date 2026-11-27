import { ERROR_CODES, REQUEST_EVENT, RESPONSE_EVENT, type BcRequest } from '@acme/bc-module-kit';

/** What the cockpit does for one action. It throws an error with `status` when the server refuses. */
export type ActionHandler = (args: Record<string, unknown>, element: HTMLElement) => unknown;

export type Actions = { [action: string]: ActionHandler };

/** What a host does for an action it has no handler for; it throws what the part gets as the error. */
export type UnknownActionHandler = (action: string, args: Record<string, unknown>, element: HTMLElement) => unknown;

const answerTo = (element: HTMLElement, detail: object) =>
  element.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail }));

const failureOf = (error: unknown) => {
  const { status, message, code } = error as { status?: number; message?: string; code?: string };
  if (typeof code === 'string') return { code, message };
  return typeof status === 'number'
    ? { code: ERROR_CODES.REFUSED, status, message }
    : { code: ERROR_CODES.FAILED, message: message ?? String(error) };
};

/**
 * Answers every `bc-request` of a web component with exactly one `bc-response` with the same
 * request id. Returns the function which stops listening.
 * An action without a handler is refused as unknown, unless `whenUnknown` takes it over.
 */
export function answerRequests(element: HTMLElement, actions: Actions, whenUnknown?: UnknownActionHandler): () => void {
  const onRequest = async (event: Event) => {
    const { requestId, action, args } = (event as CustomEvent<BcRequest>).detail;
    if (!Object.hasOwn(actions, action) && whenUnknown) {
      try {
        answerTo(element, { requestId, ok: true, result: await whenUnknown(action, args ?? {}, element) });
      } catch (error) {
        answerTo(element, { requestId, ok: false, error: failureOf(error) });
      }
      return;
    }
    if (!Object.hasOwn(actions, action)) {
      answerTo(element, { requestId, ok: false, error: { code: ERROR_CODES.UNKNOWN_ACTION, message: `This cockpit does not know the action "${action}".` } });
      return;
    }
    try {
      answerTo(element, { requestId, ok: true, result: await actions[action](args ?? {}, element) });
    } catch (error) {
      answerTo(element, { requestId, ok: false, error: failureOf(error) });
    }
  };
  element.addEventListener(REQUEST_EVENT, onRequest);
  return () => element.removeEventListener(REQUEST_EVENT, onRequest);
}
