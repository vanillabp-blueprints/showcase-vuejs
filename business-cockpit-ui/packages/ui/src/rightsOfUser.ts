import { UserRightsApi, type GroupHierarchyOfUser } from './generated/cockpit-gui-api';
import { rightsTablesOf, type RightsTable } from './rightsTables';

const userRightsApi = new UserRightsApi();

export type RightsOfUser = { tables: RightsTable[] };

let asked: Promise<RightsOfUser> | undefined;

const withoutAnswer: RightsOfUser = { tables: [] };

const readRights = async (): Promise<RightsOfUser> => {
  const answer: GroupHierarchyOfUser = await userRightsApi.getGroupHierarchyOfCurrentUser();
  return { tables: rightsTablesOf(answer) };
};

// Asked on the first call only and kept until the page is loaded again; a failed request is kept too.
export const rightsOfUser = (): Promise<RightsOfUser> => {
  asked ??= readRights().catch(() => withoutAnswer);
  return asked;
};
