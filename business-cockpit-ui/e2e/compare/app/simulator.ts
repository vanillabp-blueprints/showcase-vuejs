// The one simulator both the cockpit and the dev shells are compared against: it holds a case and user tasks of the vue-module, the react-module and the angular-module.
import { reportUserTaskCreated, reportWorkflowCreated } from '../../simulator/src/bpms-client.ts';
import { createSimulator } from '../../simulator/src/simulator.ts';

const simulator = createSimulator();
const baseOf = (workflowModuleId: string, bpmnProcessId: string) => ({ workflowModuleId, bpmnProcessId, uiUriType: 'ES_MODULES' });
const base = baseOf('vue-module', 'LoanApproval');
const reactBase = baseOf('react-module', 'TaxiRide');
const angularBase = baseOf('angular-module', 'Onboarding');
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();

// The data is reported at the BPMS API over HTTP, as a workflow module does it.
const address = 'http://127.0.0.1:' + (await simulator.listen(8084));

await reportWorkflowCreated(address, { workflowId: 'loan-1', title: { en: 'Loan 4711' }, timestamp: at(1), ...base });
await reportUserTaskCreated(address, { userTaskId: 'loan-review', workflowId: 'loan-1', taskDefinition: 'review', title: { en: 'Review the loan' }, timestamp: at(2), ...base });
await reportUserTaskCreated(address, { userTaskId: 'loan-approve', workflowId: 'loan-1', taskDefinition: 'approveLoan', title: { en: 'Approve the loan' }, timestamp: at(3), details: { amount: 500 }, ...base });

await reportWorkflowCreated(address, { workflowId: 'ride-1', title: { en: 'Ride 12' }, timestamp: at(4), details: { passenger: 'Ada' }, ...reactBase });
await reportUserTaskCreated(address, { userTaskId: 'ride-assess', workflowId: 'ride-1', taskDefinition: 'assessRisk', title: { en: 'Assess the risk' }, timestamp: at(5), details: { pickUp: 'Station', risk: 'low' }, ...reactBase });

await reportWorkflowCreated(address, { workflowId: 'onboarding-1', title: { en: 'Onboarding 7' }, timestamp: at(6), details: { employee: 'Grace' }, ...angularBase });
await reportUserTaskCreated(address, { userTaskId: 'onboarding-welcome', workflowId: 'onboarding-1', taskDefinition: 'welcome', title: { en: 'Welcome the employee' }, timestamp: at(7), details: { employee: 'Grace' }, ...angularBase });

console.log('The simulator of the comparison listens on ' + address);
