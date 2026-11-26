import { names, PROCESS, TASK } from '../names';

export const userTaskForm = (userTask: { bpmnProcessId?: string; taskDefinition?: string }) =>
  userTask.bpmnProcessId === PROCESS && userTask.taskDefinition === TASK
    ? {
        entry: 'WelcomeForm',
        element: {
          all: names.userTask(PROCESS, TASK, 'page'),
          body: names.userTask(PROCESS, TASK, 'form'),
          information: names.userTask(PROCESS, TASK, 'information'),
          actions: names.userTask(PROCESS, TASK, 'actions'),
        },
      }
    : undefined;
