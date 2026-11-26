import { names, PROCESS, REVIEW_TASK, TASK } from '../names.js';

const areasOfReview = {
  body: names.userTask(PROCESS, REVIEW_TASK, 'body'),
  information: names.userTask(PROCESS, REVIEW_TASK, 'information'),
  actions: names.userTask(PROCESS, REVIEW_TASK, 'actions'),
};

export const userTaskForm = (userTask) => {
  if (userTask.bpmnProcessId !== PROCESS) return undefined;
  if (userTask.taskDefinition === TASK) return { entry: 'ApproveLoanForm', element: names.userTask(PROCESS, TASK, 'page') };
  if (userTask.taskDefinition === REVIEW_TASK) return { entry: 'ReviewForm', element: areasOfReview };
  return undefined;
};
