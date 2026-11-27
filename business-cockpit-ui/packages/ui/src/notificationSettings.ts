import { OfficialNotificationConfigApi, type NotificationConfiguration, type NotificationMedium, type NotificationWorkflow, type RecipientMediumConfiguration } from './generated/official-gui-api';

const api = new OfficialNotificationConfigApi();

export type NotificationSettings = {
  media: NotificationMedium[];
  workflows: NotificationWorkflow[];
  configuration: NotificationConfiguration;
  recipients: RecipientMediumConfiguration[];
};

export const readNotificationSettings = async (): Promise<NotificationSettings> => {
  const [media, workflows, configuration, recipients] = await Promise.all([
    api.getNotificationMedia(), api.getNotificationWorkflows(), api.getNotificationConfiguration(), api.getRecipientConfiguration(),
  ]);
  // An answer which is no list, for example the page of a proxy in front of the cockpit, is no answer.
  if (![media, workflows, recipients].every(Array.isArray) || typeof configuration !== 'object') throw new Error('The notification settings are not what the GUI API answers.');
  return { media, workflows, configuration, recipients };
};

export const storeConfiguration = (configuration: NotificationConfiguration) =>
  api.saveNotificationConfiguration({ notificationConfiguration: configuration });

export const storeRecipient = (medium: string, values: Record<string, string>) =>
  api.saveRecipientConfiguration({ mediumType: medium, body: values });

export const kindKeyOf = ({ workflowModuleId, bpmnProcessId }: NotificationWorkflow): string => `${workflowModuleId}#${bpmnProcessId}`;
