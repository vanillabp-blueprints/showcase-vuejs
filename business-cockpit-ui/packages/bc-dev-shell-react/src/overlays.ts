import { useSyncExternalStore } from 'react';
import type { BcNotification, OpenDialog } from '@acme/bc-module-host';

// What lies above the page: the toasts and the one modal dialog a part asked for.
export type Toast = BcNotification & { id: number };

interface Overlays {
  toasts: Toast[];
  dialog?: OpenDialog;
}

let overlays: Overlays = { toasts: [] };
let lastToastId = 0;
const listeners = new Set<() => void>();

// A new object for every change, so React sees it.
const change = (changed: Partial<Overlays>): void => {
  overlays = { ...overlays, ...changed };
  listeners.forEach((listener) => listener());
};

export const showToast = (notification: BcNotification): void => change({ toasts: [...overlays.toasts, { ...notification, id: ++lastToastId }] });

export const dismissToast = (id: number): void => change({ toasts: overlays.toasts.filter((toast) => toast.id !== id) });

export const currentDialog = (): OpenDialog | undefined => overlays.dialog;

export const setDialog = (dialog: OpenDialog | undefined): void => change({ dialog });

export const useOverlays = (): Overlays =>
  useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), () => overlays);
