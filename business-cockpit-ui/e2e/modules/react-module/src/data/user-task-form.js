import { names, PROCESS, TASK } from '../names.js';

export const userTaskForm = (userTask) => {
  if (userTask.bpmnProcessId !== PROCESS || userTask.taskDefinition !== TASK) return undefined;
  return {
    entry: 'AssessRiskForm',
    element: {
      all: names.userTask(PROCESS, TASK, 'page'),
      body: names.userTask(PROCESS, TASK, 'form'),
      information: names.userTask(PROCESS, TASK, 'information'),
      actions: names.userTask(PROCESS, TASK, 'actions'),
    },
  };
};
