import { ref } from 'vue';
import { OfficialCurrentUserApi, type User } from './generated/official-gui-api';
import { goToTheLogin } from './login';

// The user of this session, for the parts of the page which tell the user's own things from others'.
export const signedInUser = ref<User>();

const officialCurrentUserApi = new OfficialCurrentUserApi();

const hasNoUser = (answer: Partial<User> | undefined): boolean => !answer?.id;

// Without a login the backend answers 200 and no body. The request which logs in carries no cookie
// yet either, so the answer is asked for a second time before the browser goes to the login.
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
