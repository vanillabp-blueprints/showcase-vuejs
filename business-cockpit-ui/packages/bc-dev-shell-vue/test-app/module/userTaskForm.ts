import type { UserTaskFormFunction } from '@acme/bc-module-kit';
import { foreignName, unhandedName, actionsPartName, approveFormName, AREAS_TASK, bodyPartName, informationPartName, PROCESS, REVIEW_TASK, reviewFormName } from './names';

export const userTaskForm: UserTaskFormFunction = (userTask) => {
  if (userTask.bpmnProcessId !== PROCESS) return undefined;
  if (userTask.taskDefinition === REVIEW_TASK) return { entry: 'ReviewForm', element: reviewFormName };
  if (userTask.taskDefinition === AREAS_TASK) {
    return { entry: 'AreaParts', element: { body: bodyPartName, information: informationPartName, actions: actionsPartName } };
  }
  if (userTask.taskDefinition === 'foreign') return { entry: 'Foreign', element: foreignName };
  if (userTask.taskDefinition === 'unhanded') return { entry: 'Unhanded', element: unhandedName };
  return { entry: 'ApproveForm', element: approveFormName };
};
