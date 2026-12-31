import { createTheme, type PaletteOptions } from '@mui/material/styles';
import { vuetifyThemes } from '@acme/bc-theme';

// Material UI takes `dark` in the dark look, and a toast has one colour in both, as in the other dev shells.
const colourOf = (main: string) => ({ main, dark: main, contrastText: '#FFFFFF' });

const levels: PaletteOptions = {
  success: colourOf('#4CAF50'),
  info: colourOf('#2196F3'),
  warning: colourOf('#FB8C00'),
  error: colourOf('#B00020'),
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
