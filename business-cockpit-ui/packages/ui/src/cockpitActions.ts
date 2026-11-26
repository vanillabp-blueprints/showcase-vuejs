import type { Actions } from '@acme/bc-module-host';
import { OfficialTasklistApi } from './generated/official-gui-api';

const userTaskIdOf = (args: Record<string, unknown>): string => String(args.userTaskId);

// The actions a part of a module may ask for; every other action is answered with UNKNOWN_ACTION.
export const cockpitActions: Actions = {
  'userTask.claim': async (args) => {
    await new OfficialTasklistApi().claimTask({ userTaskId: userTaskIdOf(args) });
  },
  'userTask.unclaim': async (args) => {
    await new OfficialTasklistApi().claimTask({ userTaskId: userTaskIdOf(args), unclaim: true });
  },
};
