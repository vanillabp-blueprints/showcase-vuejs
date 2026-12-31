import { client as cockpitClient } from './generated/cockpit-gui-api';
import { client as officialClient } from './generated/official-gui-api';
import { createClient, createConfig } from './generated/official-gui-api/client';
import { guiApiBasePathOf, updateStreamUrlOf } from './guiApiBasePath';
import { loadTheCurrentAddressAgain } from './login';
import { connectNowWhenWaiting } from './updates';

export const guiApiBasePath = guiApiBasePathOf(import.meta.env);

export const updateStreamUrl = updateStreamUrlOf(guiApiBasePath);

/** The question at the start whether anybody is logged in at all. */
const isTheQuestionForTheUser = (request: Request): boolean => new URL(request.url, window.location.href).pathname.endsWith('/app/current-user');

// The answer to that question leads to the login, see currentUser.ts. Loading the page again there could go round in circles,
// when a dev server or an nginx gives the page to a browser without a login.
const loadTheCurrentAddressOnUnauthorized = (response: Response, request: Request): Response => {
  if (response.status === 401 && !isTheQuestionForTheUser(request)) {
    loadTheCurrentAddressAgain();
  }
  return response;
};

// A refused request throws an error which tells the status of the answer.
const markWithStatus = (error: unknown, response?: Response): unknown => {
  const body = typeof error === 'object' && error ? error : { message: String(error ?? '') };
  return Object.assign(body, { status: response?.status });
};

// What is assigned to the user personally has a base path of its own.
export const clientOfMyTasks = createClient(createConfig({ throwOnError: true }));

export const configureGuiApiClients = (): void => {
  clientOfMyTasks.setConfig({ baseUrl: `${guiApiBasePath}/current-user` });
  for (const client of [officialClient, cockpitClient, clientOfMyTasks]) {
    if (client !== clientOfMyTasks) client.setConfig({ baseUrl: guiApiBasePath });
    client.interceptors.request.use((request) => { connectNowWhenWaiting(); return request; });
    client.interceptors.response.use(loadTheCurrentAddressOnUnauthorized);
    client.interceptors.error.use(markWithStatus);
  }
};
