// Data entry UserTaskForm: the one entry the cockpit asks for the form of every user task. It looks
// at the process and at the task definition, and it names the visual entry of the form and its web
// component as strings. It imports no form, so loading it loads no Vue.
//
// The form is one web component, the area 'all'. A cockpit with the areas 'body', 'information'
// and 'actions' takes it as it is: the case data on top, the fields and the buttons below.

import type { BcPageParts, GuiApiData, UserTaskFormFunction } from '@acme/bc-module-kit';
import { BPMN_PROCESS_ID, CALL_CUSTOMER, CALL_CUSTOMER_ELEMENT, CALL_CUSTOMER_FORM } from '@loan-approval';

/** The forms of the process loan_approval, by task definition. */
const loanApprovalForms: Record<string, BcPageParts> = {
  [CALL_CUSTOMER]: { entry: CALL_CUSTOMER_FORM, element: CALL_CUSTOMER_ELEMENT },
};

/** undefined tells the cockpit that this user task is not one of this module. */
export const userTaskForm: UserTaskFormFunction<GuiApiData> = (userTask) => {
  if (userTask.bpmnProcessId !== BPMN_PROCESS_ID) return undefined;
  return Object.hasOwn(loanApprovalForms, userTask.taskDefinition) ? loanApprovalForms[userTask.taskDefinition] : undefined;
};
