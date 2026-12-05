import { reactive } from 'vue';
import type { BcNotification } from '@acme/bc-module-host';

// What lies above the page: the toasts and the one modal dialog a part of a module asked for.
export type Toast = BcNotification & { id: number };

export type OpenDialog = {
  element: HTMLElement;
  // Called with what the dialog closed with; the request of `cockpit.openDialog` answers with it.
  close: (result: unknown) => void;
  // Ends the answers to the requests of the web component and its following of the language.
  stopAnswering: () => void;
};

export const overlays = reactive<{ toasts: Toast[]; dialog?: OpenDialog }>({ toasts: [] });

let lastToastId = 0;

export const showToast = (notification: BcNotification): void => {
  overlays.toasts.push({ ...notification, id: ++lastToastId });
};

export const dismissToast = (id: number): void => {
  overlays.toasts = overlays.toasts.filter((toast) => toast.id !== id);
};
