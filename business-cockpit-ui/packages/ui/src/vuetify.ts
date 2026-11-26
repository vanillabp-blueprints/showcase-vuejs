import 'vuetify/styles';
import '@acme/bc-theme/src/tokens.css';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';

// The colours of the design system (tokens/colors.css), in the form Vuetify takes. Dark mode
// follows the setting of the operating system until the user chooses.
export const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: 'system',
    themes: {
      light: {
        dark: false,
        colors: {
          background: '#FFFFFF', surface: '#FFFFFF', 'surface-variant': '#FFFBF0',
          primary: '#FFC000', 'on-primary': '#663300', 'on-background': '#663300', 'on-surface': '#663300',
        },
      },
      dark: {
        dark: true,
        colors: {
          background: '#181106', surface: '#211608', 'surface-variant': '#100B04',
          primary: '#FFC000', 'on-primary': '#663300', 'on-background': '#FFF8EB', 'on-surface': '#FFF8EB',
        },
      },
    },
  },
});
