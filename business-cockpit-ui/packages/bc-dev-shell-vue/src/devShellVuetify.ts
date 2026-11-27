import 'vuetify/styles';
import '@acme/bc-theme/src/tokens.css';
import { vuetifyThemes } from '@acme/bc-theme';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';

/** The design library with the theme of the cockpit; the app which draws the dev shell installs it with `app.use`. */
export const devShellVuetify = createVuetify({
  components,
  directives,
  theme: { defaultTheme: 'system', themes: vuetifyThemes },
});
