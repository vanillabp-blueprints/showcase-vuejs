import { createApp } from 'vue';
import CockpitApp from './CockpitApp.vue';
import { configureGuiApiClients } from './guiApiClients';
import { router } from './router';
import { vuetify } from './vuetify';

configureGuiApiClients();
createApp(CockpitApp).use(router).use(vuetify).mount('#app');
