import { names, PROCESS } from '../names.js';

export const workflowPage = (workflow) =>
  workflow.bpmnProcessId !== PROCESS
    ? undefined
    : {
        entry: 'LoanPage',
        element: {
          all: names.workflow(PROCESS, 'page'),
          body: names.workflow(PROCESS, 'body'),
          information: names.workflow(PROCESS, 'information'),
          actions: names.workflow(PROCESS, 'actions'),
        },
      };
