import type { Page } from '@playwright/test';

export type Event = { id: string; type?: string; initiator?: string; initiatorKind?: string };

// The update stream of a test delivers what the test hands over, one delivery for each connection, and then ends.
// The user interface connects again and waits for the next delivery; when does it connect is recorded.
export const answerTheUpdates = async (page: Page) => {
  const bodies: string[] = [];
  const waiting: ((body: string) => void)[] = [];
  const connectedAt: number[] = [];
  // What the next connections meet before they get a stream: a lost connection or an answer with a status.
  const refusals: ('lost' | number)[] = [];
  await page.route('**/gui/api/v1/updates', async (route) => {
    connectedAt.push(Date.now());
    const refusal = refusals.shift();
    if (refusal === 'lost') return route.abort('connectionreset');
    if (refusal) return route.fulfill({ status: refusal, body: '' });
    const body = bodies.shift() ?? await new Promise<string>((resolve) => waiting.push(resolve));
    await route.fulfill({ contentType: 'text/event-stream', body });
  });
  const deliverBody = (body: string) => (waiting.shift() ?? ((later: string) => bodies.push(later)))(body);
  return {
    connectedAt,
    refuseNext: (...next: ('lost' | number)[]) => refusals.push(...next),
    deliverPing: () => deliverBody('event: ping\ndata: {"id":"1","name":"ping"}\n\n'),
    deliverCases: (events: Event[]) => deliverBody(`event: Workflow\ndata: ${JSON.stringify(events.map(({ id, type, ...who }) =>
      ({ event: { id, name: 'Workflow', type: type ?? 'UPDATE', ...who }, source: 'Workflow', timestamp: 1, workflowModuleId: 'orders' })))}\n\n`),
    deliverReload: (kind: 'UserTask' | 'Workflow') => deliverBody(`event: ${kind}\ndata: ${JSON.stringify([{ event: { id: '', name: kind, type: 'RELOAD' }, source: kind, timestamp: 1 }])}\n\n`),
    deliver: (events: Event[]) => deliverBody(`event: UserTask\ndata: ${JSON.stringify(events.map(({ id, type, ...who }) =>
      ({ event: { id, name: 'UserTask', type: type ?? 'UPDATE', ...who }, source: 'UserTask', timestamp: 1, workflowModuleId: 'orders' })))}\n\n`),
  };
};
