import { expect, test as base } from '@playwright/test';

// Every spec of the cockpit takes `test` from here, so that
// - GET /workflow-module is answered with no modules unless the spec answers it itself (a context route registered first loses against any later one, a page route wins over this one),
//   because an unanswered request is served index.html by the dev server and the cockpit cannot read the list of modules from it,
// - the settings of the user are empty and accepted when written, unless the spec answers them itself,
// - a console.error, console.warn or an uncaught error of any page fails the test, unless the test announced it with `expectConsoleError`.
// The browser reports a request with an error status as "Failed to load resource ..."; the tests answer many requests with 404 or 5xx on purpose and
// the cockpit says what it makes of them itself, so these browser lines are not counted.
const browsersOwnLine = /^Failed to load resource/;

type Fixtures = {
  // Announces that the test provokes a console.error or console.warn whose text matches.
  expectConsoleError: (message: RegExp) => void;
};

export const test = base.extend<Fixtures>({
  expectConsoleError: [async ({ context }, use) => {
    const announced: RegExp[] = [];
    const seen: string[] = [];
    context.on('console', (message) => {
      if (message.type() === 'error' && !browsersOwnLine.test(message.text())) seen.push(`console.error: ${message.text()}`);
      if (message.type() === 'warning') seen.push(`console.warn: ${message.text()}`);
    });
    context.on('weberror', (webError) => seen.push(`uncaught error: ${webError.error().stack ?? webError.error().message}`));
    // The dev server prints what its client forwards of console.error; an announced error is not forwarded, so that the output of a run holds only the unexpected.
    await context.routeWebSocket(/^ws:\/\/[^/]+\/\?token=/, (socket) => {
      const server = socket.connectToServer();
      socket.onMessage((data) => {
        const forwarded = typeof data === 'string' && data.includes('vite:forward-console') ? (JSON.parse(data).data?.data as { level?: string; message?: string } | undefined) : undefined;
        if ((forwarded?.level === 'error' || forwarded?.level === 'warn') && announced.some((message) => message.test(`console.${forwarded.level}: ${forwarded.message}`))) return;
        server.send(data);
      });
    });
    await context.route('**/gui/api/v1/workflow-module', (route) => route.fulfill({ json: { modules: [] } }));
    // Nobody has written a setting yet, and a write is accepted.
    await context.route('**/gui/api/v1/app/current-user/settings/**', (route) => route.fulfill({ status: route.request().method() === 'PUT' ? 204 : 404 }));
    await use((message) => void announced.push(message));
    const unexpected = seen.filter((line) => !announced.some((message) => message.test(line)));
    expect(unexpected, 'console errors the test did not announce with expectConsoleError').toEqual([]);
  }, { auto: true }],
});

export { expect };
