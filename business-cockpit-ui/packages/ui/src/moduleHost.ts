import { createModuleHost } from '@acme/bc-module-host';
import { OfficialWorkflowModulesApi } from './generated/official-gui-api';

// The one registry and loader of the user interface: no screen imports a part of a module itself.
export const moduleHost = createModuleHost();

// The modules the user may see, asked once and kept for every part of the user interface.
let registered: Promise<void> | undefined;

export const registerTheModules = (): Promise<void> => {
  registered ??= new OfficialWorkflowModulesApi().getWorkflowModules().then(({ modules }) => {
    for (const { id, uri } of modules) {
      if (uri) moduleHost.register(id, uri);
    }
  });
  return registered;
};
