import { AREA_ALL, type BcElementProps } from '@acme/bc-module-kit';

/** Where a web component is shown decides which properties the cockpit sets on it. */
export type PartKind = 'userTaskArea' | 'workflowArea' | 'dialog' | 'other';

export type PartContext = Pick<BcElementProps, 'userTask' | 'workflow' | 'workflowModule' | 'language' | 'currentUser' | 'data' | 'area'>;

export function propertiesOfPart(kind: PartKind, context: PartContext): Partial<PartContext> {
  const { userTask, workflow, workflowModule, language, currentUser, data } = context;
  const area = context.area ?? AREA_ALL;
  switch (kind) {
    case 'userTaskArea':
      return { userTask, area, language, currentUser };
    case 'workflowArea':
      return { workflow, area, language, currentUser };
    case 'dialog':
      return { workflowModule, language, currentUser, data };
    default:
      return { workflowModule, language, currentUser };
  }
}
