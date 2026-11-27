import { signal } from '@angular/core';
import type { BcNotification, OpenDialog } from '@acme/bc-module-host';

// What lies above the page: the toasts and the one modal dialog a part asked for.
export type Toast = BcNotification & { id: number };

// How long a toast stays when the developer does not click it away.
const TOAST_MS = 5000;

export const toasts = signal<Toast[]>([]);
export const dialog = signal<OpenDialog | undefined>(undefined);
let lastToastId = 0;

export const dismissToast = (id: number): void => toasts.update((shown) => shown.filter((toast) => toast.id !== id));

export const showToast = (notification: BcNotification): void => {
  const id = ++lastToastId;
  toasts.update((shown) => [...shown, { ...notification, id }]);
  if (!notification.sticky) setTimeout(() => dismissToast(id), TOAST_MS);
};

export const currentDialog = (): OpenDialog | undefined => dialog();

export const setDialog = (opened: OpenDialog | undefined): void => dialog.set(opened);
