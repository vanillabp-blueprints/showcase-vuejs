import type { UserTaskFormFunction } from '@acme/bc-module-kit';
import { actionsPartName, approveFormName, AREAS_TASK, bodyPartName, informationPartName, PROCESS, REVIEW_TASK, reviewFormName } from './names';

export const userTaskForm: UserTaskFormFunction = (userTask) => {
  if (userTask.bpmnProcessId !== PROCESS) return undefined;
  if (userTask.taskDefinition === REVIEW_TASK) return { entry: 'ReviewForm', element: reviewFormName };
  if (userTask.taskDefinition === AREAS_TASK) {
    return { entry: 'AreaParts', element: { body: bodyPartName, information: informationPartName, actions: actionsPartName } };
  }
  return { entry: 'ApproveForm', element: approveFormName };
};
