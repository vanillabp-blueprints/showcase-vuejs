import { createModuleHost } from '@acme/bc-module-host';
import { OfficialWorkflowModulesApi, type WorkflowModule } from './generated/official-gui-api';

// Who wants to know that a module was deployed again: the header and the menu ask their data entries again.
type NewBuildListener = (workflowModuleId: string) => void;
const newBuildListeners = new Set<NewBuildListener>();

export const onNewBuildOfModule = (listener: NewBuildListener): (() => void) => {
  newBuildListeners.add(listener);
  return () => newBuildListeners.delete(listener);
};

// The one registry and loader of the user interface: no screen imports a part of a module itself.
export const moduleHost = createModuleHost({
  onNewBuild: (workflowModuleId) => newBuildListeners.forEach((listener) => listener(workflowModuleId)),
});

const modulesApi = new OfficialWorkflowModulesApi();

const register = ({ id, uri }: WorkflowModule): void => {
  if (uri) moduleHost.register(id, uri);
};

// The modules the user may see, asked once and kept for every part of the user interface.
let registered: Promise<void> | undefined;

export const registerTheModules = (): Promise<void> => {
  registered ??= modulesApi.getWorkflowModules().then((answer) => {
    if (!Array.isArray(answer?.modules)) throw new Error('The registry of the workflow modules did not answer with a list of modules.');
    answer.modules.forEach(register);
  });
  return registered;
};

// A module which registered after the page loaded is asked for by its id the first time a row of it shows up.
// The answer is kept, also a refusal, so that a module the user may not see is asked for once.
const lateModules = new Map<string, Promise<void>>();

export const registerLateModule = async (workflowModuleId: string): Promise<void> => {
  await registerTheModules().catch(() => undefined);
  if (moduleHost.isRegistered(workflowModuleId)) return;
  if (!lateModules.has(workflowModuleId)) {
    lateModules.set(
      workflowModuleId,
      modulesApi.getWorkflowModule({ workflowModuleId }).then(register).catch(() => undefined),
    );
  }
  return lateModules.get(workflowModuleId);
};
