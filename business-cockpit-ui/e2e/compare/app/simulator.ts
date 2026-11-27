// The one simulator both the cockpit and the dev shells are compared against: it holds a case and user tasks of the vue-module, the react-module and the angular-module.
import { createSimulator } from '../../simulator/src/simulator.ts';

const simulator = createSimulator();
const baseOf = (workflowModuleId: string, bpmnProcessId: string) => ({ workflowModuleId, bpmnProcessId, workflowModuleUri: `/wm/${workflowModuleId}`, uiUri: '/form', uiUriType: 'ES_MODULES' });
const base = baseOf('vue-module', 'LoanApproval');
const reactBase = baseOf('react-module', 'TaxiRide');
const angularBase = baseOf('angular-module', 'Onboarding');
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();

simulator.reportWorkflow({ id: 'loan-1', title: { en: 'Loan 4711' }, createdAt: at(1), updatedAt: at(1), ...base });
simulator.reportUserTask({ id: 'loan-review', workflowId: 'loan-1', taskDefinition: 'review', title: { en: 'Review the loan' }, createdAt: at(2), updatedAt: at(2), ...base });
simulator.reportUserTask({ id: 'loan-approve', workflowId: 'loan-1', taskDefinition: 'approveLoan', title: { en: 'Approve the loan' }, createdAt: at(3), updatedAt: at(3), details: { amount: 500 }, ...base });

simulator.reportWorkflow({ id: 'ride-1', title: { en: 'Ride 12' }, createdAt: at(4), updatedAt: at(4), details: { passenger: 'Ada' }, ...reactBase });
simulator.reportUserTask({ id: 'ride-assess', workflowId: 'ride-1', taskDefinition: 'assessRisk', title: { en: 'Assess the risk' }, createdAt: at(5), updatedAt: at(5), details: { pickUp: 'Station', risk: 'low' }, ...reactBase });

simulator.reportWorkflow({ id: 'onboarding-1', title: { en: 'Onboarding 7' }, createdAt: at(6), updatedAt: at(6), details: { employee: 'Grace' }, ...angularBase });
simulator.reportUserTask({ id: 'onboarding-welcome', workflowId: 'onboarding-1', taskDefinition: 'welcome', title: { en: 'Welcome the employee' }, createdAt: at(7), updatedAt: at(7), details: { employee: 'Grace' }, ...angularBase });

console.log('The simulator of the comparison listens on http://127.0.0.1:' + (await simulator.listen(8084)));
