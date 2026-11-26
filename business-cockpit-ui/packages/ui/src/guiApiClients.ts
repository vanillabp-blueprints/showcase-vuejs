import { client as cockpitClient } from './generated/cockpit-gui-api';
import { client as officialClient } from './generated/official-gui-api';
import { guiApiBasePathOf, updateStreamUrlOf } from './guiApiBasePath';
import { goToTheLogin } from './login';

export const guiApiBasePath = guiApiBasePathOf(import.meta.env);

export const updateStreamUrl = updateStreamUrlOf(guiApiBasePath);

const sendToTheLoginOnUnauthorized = (response: Response): Response => {
  if (response.status === 401) {
    goToTheLogin();
  }
  return response;
};

export const configureGuiApiClients = (): void => {
  for (const client of [officialClient, cockpitClient]) {
    client.setConfig({ baseUrl: guiApiBasePath });
    client.interceptors.response.use(sendToTheLoginOnUnauthorized);
  }
};
