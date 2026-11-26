import { OfficialCurrentUserApi, type User } from './generated/official-gui-api';
import { goToTheLogin } from './login';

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
  return answer;
};
