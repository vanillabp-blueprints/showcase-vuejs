import type { UserTaskFormFunction } from '@acme/bc-module-kit';
import { approveFormName, PROCESS, REVIEW_TASK, reviewFormName } from './names';

export const userTaskForm: UserTaskFormFunction = (userTask) => {
  if (userTask.bpmnProcessId !== PROCESS) return undefined;
  if (userTask.taskDefinition === REVIEW_TASK) return { entry: 'ReviewForm', element: reviewFormName };
  return { entry: 'ApproveForm', element: approveFormName };
};
