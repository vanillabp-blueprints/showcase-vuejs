// The one simulator both the cockpit and the dev shell are compared against: it holds the loan of the vue-module.
import { createSimulator } from '../../simulator/src/simulator.ts';

const simulator = createSimulator();
const base = { workflowModuleId: 'vue-module', bpmnProcessId: 'LoanApproval', workflowModuleUri: '/wm/vue-module', uiUri: '/form', uiUriType: 'ES_MODULES' };
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();

simulator.reportWorkflow({ id: 'loan-1', title: { en: 'Loan 4711' }, createdAt: at(1), updatedAt: at(1), ...base });
simulator.reportUserTask({ id: 'loan-review', workflowId: 'loan-1', taskDefinition: 'review', title: { en: 'Review the loan' }, createdAt: at(2), updatedAt: at(2), ...base });
simulator.reportUserTask({ id: 'loan-approve', workflowId: 'loan-1', taskDefinition: 'approveLoan', title: { en: 'Approve the loan' }, createdAt: at(3), updatedAt: at(3), details: { amount: 500 }, ...base });

console.log('The simulator of the comparison listens on http://127.0.0.1:' + (await simulator.listen(8084)));
