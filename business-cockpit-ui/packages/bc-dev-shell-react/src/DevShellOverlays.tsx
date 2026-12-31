import { useCallback } from 'react';
import Alert from '@mui/material/Alert';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import Snackbar from '@mui/material/Snackbar';
import { ThemeProvider } from '@mui/material/styles';
import { devShellTheme } from './designLibrary.js';
import { dismissToast, useOverlays, type Toast } from './overlays.js';

// How long a toast stays when the developer does not click it away.
const TOAST_MS = 5000;
const TOAST_HEIGHT_PX = 64;

const ToastOfPart = ({ id, level, text, sticky, index }: Toast & { index: number }) => (
  <Snackbar
    open
    autoHideDuration={sticky ? null : TOAST_MS}
    onClose={(_, reason) => { if (reason === 'timeout') dismissToast(id); }}
    anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    style={{ marginBottom: index * TOAST_HEIGHT_PX }}
    data-testid={`toast-${level}`}
  >
    <Alert severity={level} variant="filled" icon={false} role="status" sx={{ cursor: 'pointer', color: '#FFFFFF' }} onClick={() => dismissToast(id)}>{text}</Alert>
  </Snackbar>
);

/** The toasts and the modal dialog of the dev shell, built from components of Material UI. */
export const DevShellOverlays = () => {
  const { toasts, dialog } = useOverlays();
  // The web component belongs to the dialog while it is open. The function stays the same until another dialog opens. React
  // would call a new one after every toast, and the web component would be moved and lose what the user has typed.
  const placeWebComponent = useCallback((place: HTMLDivElement | null) => { if (dialog) place?.append(dialog.element); }, [dialog]);
  return (
    <ThemeProvider theme={devShellTheme}>
      {/* It has no onClose, so only the part closes its dialog, never the Escape key. In the dark look Material UI lays a light
          image over the surface of the theme, and the cockpit has none. */}
      <Dialog open={dialog !== undefined} maxWidth="sm" fullWidth data-testid="part-dialog" slotProps={{ paper: { sx: { backgroundImage: 'none' } } }}>
        <DialogContent ref={placeWebComponent} />
      </Dialog>
      {toasts.map((toast, index) => <ToastOfPart key={toast.id} {...toast} index={index} />)}
    </ThemeProvider>
  );
};
