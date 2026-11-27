import { answerRequests, createPageBus, propertiesOfPart, type Actions, type BcElementRef, type PartContext, type PartKind } from '@acme/bc-module-host';
import { watch } from 'vue';
import { createCockpitActions, type OpenedDialog } from './cockpitActions';
import { moduleHost } from './moduleHost';
import { language } from './wording';

// Which workflow module draws a part: a dialog it opens belongs to the same module.
const moduleOfPart = new WeakMap<HTMLElement, string>();

const openDialogOf = async (asker: HTMLElement, { element, entry }: BcElementRef, data: unknown): Promise<OpenedDialog> => {
  const workflowModuleId = moduleOfPart.get(asker)!;
  const drawn = await moduleHost.draw(workflowModuleId, { element, entry });
  const dialog = drawn?.all;
  if (!dialog) throw new Error(`The module ${workflowModuleId} draws no dialog "${String(element)}".`);
  const stopAnswering = setUpPart(dialog, 'dialog', workflowModuleId, { data, currentUser: (asker as HTMLElement & PartContext).currentUser });
  return { element: dialog, stopAnswering };
};

// The messages between the areas of the page which shows now; a page joins its areas and clears it when it is left.
export const pageBus = createPageBus();

const cockpitActions: Actions = { ...createCockpitActions(openDialogOf), ...pageBus.actions };

// The properties of a part and the answers to its requests; returns the function which ends both.
// A part which stays on the page while the user changes the language gets the new language.
export function setUpPart(
  element: HTMLElement,
  kind: PartKind,
  workflowModuleId: string,
  context: Omit<PartContext, 'workflowModule' | 'language'> & { actions?: Actions },
): () => void {
  moduleOfPart.set(element, workflowModuleId);
  const { actions, ...properties } = context;
  Object.assign(element, propertiesOfPart(kind, { workflowModule: { id: workflowModuleId }, language: language.value, ...properties }));
  const stopAnswering = answerRequests(element, { ...cockpitActions, ...actions });
  const stopFollowingLanguage = watch(language, (changed) => Object.assign(element, { language: changed }));
  return () => {
    stopAnswering();
    stopFollowingLanguage();
  };
}
