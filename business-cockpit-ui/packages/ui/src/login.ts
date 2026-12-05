// The login belongs to the backend. The user interface only sends the browser there, as a whole page.
const loginPathOfTheBackend = '/oauth2/authorization/keycloak';

export const goToTheLogin = (): void => {
  window.location.assign(loginPathOfTheBackend);
};

// The backend asks for the login before every page, and it keeps the address while the user logs in.
// So after the login the browser comes back to the screen the user was on.
export const loadTheCurrentAddressAgain = (): void => {
  window.location.assign(window.location.href);
};
