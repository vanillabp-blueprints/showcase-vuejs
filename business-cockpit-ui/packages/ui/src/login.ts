// The login belongs to the backend. The user interface only sends the browser there, as a whole page.
const loginPathOfTheBackend = '/oauth2/authorization/keycloak';

export const goToTheLogin = (): void => {
  window.location.assign(loginPathOfTheBackend);
};
