import 'vuetify/styles';
import '@acme/bc-theme/src/tokens.css';
import './popover.css';
import { vuetifyThemes } from '@acme/bc-theme';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg';

// Dark mode follows the setting of the operating system until the user chooses.
export const vuetify = createVuetify({
  components,
  directives,
  icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
  theme: { defaultTheme: 'system', themes: vuetifyThemes },
});
