// The simulator the tests of the Vue dev shell run against, with the data a workflow module would report.
import { createServer } from 'node:http';
import { createSimulator } from '../../../e2e/simulator/src/simulator.ts';

const simulator = createSimulator();
const base = { workflowModuleId: 'test-module', bpmnProcessId: 'review', workflowModuleUri: '/wm/test-module', uiUri: '/form', uiUriType: 'WEBCOMPONENT' };
const at = (day: number) => new Date(Date.UTC(2026, 0, day)).toISOString();

simulator.reportWorkflow({ id: 'case-1', title: { en: 'Contract 4711' }, createdAt: at(1), updatedAt: at(1), ...base });
simulator.reportUserTask({ id: 'task-review', workflowId: 'case-1', taskDefinition: 'review-document', title: { en: 'Review the contract' }, createdAt: at(2), updatedAt: at(2), details: { amount: 120 }, ...base });
simulator.reportUserTask({ id: 'task-approve', workflowId: 'case-1', taskDefinition: 'approve', title: { en: 'Approve the contract' }, createdAt: at(3), updatedAt: at(3), ...base });
// Enough more user tasks that the list has a second block.
for (let number = 1; number <= 20; number++) {
    // The next two older ones are forms whose web component names break a rule: a name of another module, and a name nobody handed a component for.
  const own = { 20: { taskDefinition: 'areas', bpmnProcessId: 'review' }, 19: { taskDefinition: 'foreign', bpmnProcessId: 'review' }, 18: { taskDefinition: 'unhanded', bpmnProcessId: 'review' } }[number]
    ?? { taskDefinition: 'approve', bpmnProcessId: 'other' };
  simulator.reportUserTask({ id: `task-filler-${number}`, title: { en: `Filler ${number}` }, createdAt: at(-number), updatedAt: at(-number), ...base, ...own });
}

console.log('The simulator of the Vue dev shell listens on http://127.0.0.1:' + (await simulator.listen(8082)));

// The backend of the workflow module, which the dev server reaches below /wm/<id>.
createServer((request, response) => {
  const found = request.url === '/wm/test-module/greeting';
  response.writeHead(found ? 200 : 404, { 'content-type': 'text/plain' }).end(found ? 'hello from the workflow module' : 'not found');
}).listen(8083, '127.0.0.1');

// The workflow modules the start page lists: one for everybody, two for users in a group.
for (const [id, accessibleToGroups] of [['test-module', []], ['risk-module', ['RISK_ASSESSMENT']], ['admin-module', ['ADMIN']]] as const) {
  await fetch(`http://127.0.0.1:8082/bpms/api/v1_1/workflow-module/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ uri: `/wm/${id}`, accessibleToGroups }) });
}
