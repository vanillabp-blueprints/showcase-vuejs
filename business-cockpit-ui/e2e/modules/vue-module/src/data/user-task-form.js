import { names, PROCESS, TASK } from '../names.js';

export const userTaskForm = (userTask) =>
  userTask.bpmnProcessId === PROCESS && userTask.taskDefinition === TASK
    ? { entry: 'ApproveLoanForm', element: names.userTask(PROCESS, TASK, 'page') }
    : undefined;
