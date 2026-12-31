import { createTheme, type PaletteOptions } from '@mui/material/styles';
import { vuetifyThemes } from '@acme/bc-theme';

// The colours of a toast are the ones of the cockpit's toasts.
const levels: PaletteOptions = {
  success: { main: '#4CAF50', contrastText: '#FFFFFF' },
  info: { main: '#2196F3', contrastText: '#FFFFFF' },
  warning: { main: '#FB8C00', contrastText: '#FFFFFF' },
  error: { main: '#B00020', contrastText: '#FFFFFF' },
};

const paletteOf = ({ colors }: (typeof vuetifyThemes)['light']): PaletteOptions => ({
  ...levels,
  primary: { main: colors.primary, contrastText: colors['on-primary'] },
  background: { default: colors.background, paper: colors.surface },
  text: { primary: colors['on-surface'] },
});

/** The theme of the cockpit for Material UI, light or dark as the operating system says. */
export const devShellTheme = createTheme({
  cssVariables: true,
  colorSchemes: { light: { palette: paletteOf(vuetifyThemes.light) }, dark: { palette: paletteOf(vuetifyThemes.dark) } },
  typography: { fontFamily: 'inherit' },
});
