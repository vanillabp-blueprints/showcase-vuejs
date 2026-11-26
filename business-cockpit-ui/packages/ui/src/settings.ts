import { UserSettingsApi } from './generated/cockpit-gui-api';
import { createSettingsService, settingKeyOf } from './settingsService';

const userSettingsApi = new UserSettingsApi();

const notFound = 404;

// A setting nobody has written yet is not an error, it has no value.
const readOneSetting = async (key: string): Promise<unknown> => {
  try {
    return await userSettingsApi.getSettingOfCurrentUser({ key });
  } catch (failure) {
    if ((failure as { status?: number })?.status === notFound) return undefined;
    throw failure;
  }
};

// The one settings service of the user interface. No other code calls the settings endpoints.
export const settings = createSettingsService({
  read: readOneSetting,
  write: async (key, value) => {
    await userSettingsApi.putSettingOfCurrentUser({ key, body: value });
  },
});

export const languageSettingKey = settingKeyOf('language');
