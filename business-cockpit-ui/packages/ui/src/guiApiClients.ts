import { client as cockpitClient } from './generated/cockpit-gui-api';
import { client as officialClient } from './generated/official-gui-api';
import { guiApiBasePathOf, updateStreamUrlOf } from './guiApiBasePath';

export const guiApiBasePath = guiApiBasePathOf(import.meta.env);

export const updateStreamUrl = updateStreamUrlOf(guiApiBasePath);

export const configureGuiApiClients = (): void => {
  officialClient.setConfig({ baseUrl: guiApiBasePath });
  cockpitClient.setConfig({ baseUrl: guiApiBasePath });
};
