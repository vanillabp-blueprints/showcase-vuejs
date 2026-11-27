import { reactive } from 'vue';
import type { BcNotification, OpenDialog } from '@acme/bc-module-host';

// What lies above the page: the toasts and the one modal dialog a part asked for.
export type Toast = BcNotification & { id: number };

export const overlays = reactive<{ toasts: Toast[]; dialog?: OpenDialog }>({ toasts: [] });

let lastToastId = 0;

export const showToast = (notification: BcNotification): void => {
  overlays.toasts.push({ ...notification, id: ++lastToastId });
};

export const dismissToast = (id: number): void => {
  overlays.toasts = overlays.toasts.filter((toast) => toast.id !== id);
};
