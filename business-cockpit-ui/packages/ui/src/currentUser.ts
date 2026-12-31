import { ref } from 'vue';
import { OfficialCurrentUserApi, type User } from './generated/official-gui-api';
import { goToTheLogin } from './login';

// The user of this session, for the parts of the page which tell the user's own things from others'.
export const signedInUser = ref<User>();

const officialCurrentUserApi = new OfficialCurrentUserApi();

const askForTheUser = async (): Promise<User | undefined> => {
  const answer: Partial<User> | undefined = await officialCurrentUserApi.currentUser().catch((error: { status?: number }) => {
    if (error.status === 401) return undefined;
    throw error;
  });
  return answer?.id ? (answer as User) : undefined;
};

// Without a login the backend answers 401. The request which logs in itself gets 200 and no body, because only its answer
// carries the cookie. So the question is asked a second time before the browser goes to the login.
export const loadCurrentUser = async (): Promise<User | undefined> => {
  signedInUser.value = (await askForTheUser()) ?? (await askForTheUser());
  if (!signedInUser.value) goToTheLogin();
  return signedInUser.value;
};
