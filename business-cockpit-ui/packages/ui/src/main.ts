import { createApp } from 'vue';
import CockpitApp from './CockpitApp.vue';
import { configureGuiApiClients } from './guiApiClients';

configureGuiApiClients();
createApp(CockpitApp).mount('#app');
