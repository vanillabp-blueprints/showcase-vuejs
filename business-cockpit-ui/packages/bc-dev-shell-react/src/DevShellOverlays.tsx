import { useEffect, useRef } from 'react';
import { dismissToast, useOverlays } from './overlays.js';

// How long a toast stays when the developer does not click it away.
const TOAST_MS = 5000;

const Toast = ({ id, level, text, sticky }: { id: number; level: string; text: string; sticky?: boolean }) => {
  useEffect(() => {
    if (sticky) return;
    const timer = setTimeout(() => dismissToast(id), TOAST_MS);
    return () => clearTimeout(timer);
  }, [id, sticky]);
  return (
    <div className="dev-shell-toast" role="status" data-level={level} data-testid={`toast-${level}`} onClick={() => dismissToast(id)}>
      {text}
    </div>
  );
};

/** The toasts and the modal dialog of the dev shell. The native modal dialog takes the clicks away from the page below it. */
export const DevShellOverlays = () => {
  const { toasts, dialog } = useOverlays();
  const dialogRef = useRef<HTMLDialogElement>(null);

  // The web component belongs to the dialog while it is open.
  useEffect(() => {
    const place = dialogRef.current;
    if (!place || !dialog) return;
    place.append(dialog.element);
    place.showModal();
    return () => place.close();
  }, [dialog]);

  return (
    <>
      {dialog ? <dialog ref={dialogRef} className="dev-shell-dialog" data-testid="part-dialog" onCancel={(event) => event.preventDefault()} /> : null}
      <div className="toasts" data-testid="toasts">
        {toasts.map(({ id, level, text, sticky }) => <Toast key={id} id={id} level={level} text={text} sticky={sticky} />)}
      </div>
    </>
  );
};
