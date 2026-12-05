import type { Component } from 'vue';
import { createShellActions as createActions, type ShellActions, type ShellContext } from '@acme/bc-module-host';
import { loadUserTask, loadUserTasksOfWorkflow } from './devShellClients.js';
import { createPartElement } from './hostElements.js';
import { overlays, showToast } from './overlays.js';

export type { ShellActions };

/** What the dev shell of Vue hands to the neutral actions: its components, its overlays and its client. */
export type VueShellContext = Omit<ShellContext<Component>, 'overlays' | 'createPart' | 'loadUserTask' | 'loadUserTasksOfWorkflow'>;

export const createShellActions = (context: VueShellContext): ShellActions =>
  createActions({
    ...context,
    overlays: { showToast, dialog: () => overlays.dialog, setDialog: (dialog) => (overlays.dialog = dialog) },
    createPart: createPartElement,
    loadUserTask,
    loadUserTasksOfWorkflow,
  });
