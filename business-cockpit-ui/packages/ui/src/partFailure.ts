import { BcHostError } from '@acme/bc-module-host';
import type { Texts } from './translation';

// A failed load may be tried again; a web component which is wrong in the module stays wrong until the module is fixed.
const loadCodes = ['MANIFEST_FAILED', 'ENTRY_FAILED'];

export const canBeTriedAgain = (error: unknown): boolean => !(error instanceof BcHostError) || loadCodes.includes(error.code);

// A name an earlier build defined cannot be defined again: only a reload shows the new build.
export const needsReload = (error: unknown): boolean => error instanceof BcHostError && error.code === 'ALREADY_DEFINED';

export const noteOfFailure = (error: unknown, workflowModuleId: string, texts: Texts): string => {
  const place = { module: workflowModuleId, entry: (error as BcHostError).entry ?? '', element: (error as BcHostError).element ?? '', prefix: (error as BcHostError).prefix ?? '' };
  const template = {
    ALREADY_DEFINED: texts.partUpdated,
    ELEMENT_NOT_DEFINED: texts.partNotDefined,
    ELEMENT_FAILED: texts.partCannotBeCreated,
    WRONG_ELEMENT_NAME: texts.partWrongName,
  }[(error as BcHostError).code as string] ?? texts.partLoadFailed;
  return template.replace(/\{(\w+)\}/g, (_, name: keyof typeof place) => place[name]);
};
