// The simulator the tests of the Vue dev shell run against, with the data a workflow module would report.
import { createServer } from 'node:http';
import { registerWorkflowModule, reportUserTaskCreated, reportWorkflowCreated } from '../../../e2e/simulator/src/bpms-client.ts';
import { createSimulator } from '../../../e2e/simulator/src/simulator.ts';

const simulator = createSimulator();
const base = { workflowModuleId: 'test-module', bpmnProcessId: 'review', uiUriType: 'WEBCOMPONENT' };
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();

const address = 'http://127.0.0.1:' + (await simulator.listen(8082));

// The workflow modules the start page lists: each for users in its groups, and one without groups, which is
// for nobody.
for (const [id, accessibleToGroups] of [['test-module', ['ADMIN', 'RISK_ASSESSMENT']], ['module-of-nobody', []], ['risk-module', ['RISK_ASSESSMENT']], ['admin-module', ['ADMIN']]] as const) {
  await registerWorkflowModule(address, id, [...accessibleToGroups]);
}

// The data a workflow module would report, over HTTP like it does.
await reportWorkflowCreated(address, { workflowId: 'case-1', title: { en: 'Contract 4711' }, timestamp: at(1), ...base });
await reportUserTaskCreated(address, { userTaskId: 'task-review', workflowId: 'case-1', taskDefinition: 'review-document', title: { en: 'Review the contract' }, timestamp: at(2), details: { amount: 120 }, ...base });
await reportUserTaskCreated(address, { userTaskId: 'task-approve', workflowId: 'case-1', taskDefinition: 'approve', title: { en: 'Approve the contract' }, timestamp: at(3), ...base });
// Enough more user tasks that the list has a second block.
for (let number = 1; number <= 20; number++) {
  // The next two older ones are forms whose web component names break a rule: a name of another module, and a name nobody handed a component for.
  const own = { 20: { taskDefinition: 'areas', bpmnProcessId: 'review' }, 19: { taskDefinition: 'foreign', bpmnProcessId: 'review' }, 18: { taskDefinition: 'unhanded', bpmnProcessId: 'review' } }[number]
    ?? { taskDefinition: 'approve', bpmnProcessId: 'other' };
  await reportUserTaskCreated(address, { userTaskId: `task-filler-${number}`, title: { en: `Filler ${number}` }, timestamp: at(-number), ...base, ...own });
}

console.log('The simulator of the Vue dev shell listens on ' + address);

// The backend of the workflow module, which the dev server reaches below /wm/<id>.
createServer((request, response) => {
  const found = request.url === '/wm/test-module/greeting';
  response.writeHead(found ? 200 : 404, { 'content-type': 'text/plain' }).end(found ? 'hello from the workflow module' : 'not found');
}).listen(8083, '127.0.0.1');
