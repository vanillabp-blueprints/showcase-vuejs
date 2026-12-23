import { ref } from 'vue';
import { OfficialCurrentUserApi, type User } from './generated/official-gui-api';
import { goToTheLogin } from './login';

// The user of this session, for the parts of the page which tell the user's own things from others'.
export const signedInUser = ref<User>();

const officialCurrentUserApi = new OfficialCurrentUserApi();

const hasNoUser = (answer: Partial<User> | undefined): boolean => !answer?.id;

// Without a login the backend answers 401, and the client loads the address again, which leads to the
// login (guiApiClients.ts). The request which logs in itself gets 200 and no body, because only its answer
// carries the cookie. So an empty answer is asked for a second time before the browser goes to the login.
export const loadCurrentUser = async (): Promise<User | undefined> => {
  let answer = await officialCurrentUserApi.currentUser();
  if (hasNoUser(answer)) {
    answer = await officialCurrentUserApi.currentUser();
  }
  if (hasNoUser(answer)) {
    goToTheLogin();
    return undefined;
  }
  signedInUser.value = answer;
  return answer;
};
