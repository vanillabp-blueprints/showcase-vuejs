import { defineComponent, h, nextTick, ref, watch } from 'vue';
import { VCard, VDialog, VSnackbar } from 'vuetify/components';
import { dismissToast, overlays } from './overlays.js';

// How long a toast stays when the developer does not click it away.
const TOAST_MS = 5000;

/** The toasts and the modal dialog of the dev shell, built from components of the design library as in the cockpit. */
export const DevShellOverlays = defineComponent({
  name: 'DevShellOverlays',
  setup() {
    const dialogPlace = ref<HTMLElement>();

    // The web component belongs to the dialog while it is open.
    watch(() => overlays.dialog, async (dialog) => {
      await nextTick();
      if (dialog) dialogPlace.value?.append(dialog.element);
    });

    return () => [
      h(VDialog, { modelValue: overlays.dialog !== undefined, persistent: true, maxWidth: 640, 'data-testid': 'part-dialog' }, () =>
        h(VCard, null, () => h('div', { ref: dialogPlace, class: 'dialog-place' }))),
      h('div', { class: 'toasts', 'data-testid': 'toasts' }, overlays.toasts.map((toast, index) =>
        h(
          VSnackbar,
          {
            key: toast.id,
            modelValue: true,
            timeout: toast.sticky ? -1 : TOAST_MS,
            color: toast.level,
            style: { marginBottom: `${index * 64}px` },
            location: 'bottom',
            'data-testid': `toast-${toast.level}`,
            'onUpdate:modelValue': () => dismissToast(toast.id),
          },
          () => h('div', { class: 'toast-text', style: { cursor: 'pointer' }, onClick: () => dismissToast(toast.id) }, toast.text),
        ))),
    ];
  },
});
