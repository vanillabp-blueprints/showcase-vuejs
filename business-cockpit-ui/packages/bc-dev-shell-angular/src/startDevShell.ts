import { createComponent, provideZonelessChangeDetection } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { DevShellApp, type DevShellProps } from './DevShellApp.js';

export type { DevShellProps };

/** Draws the dev shell, zoneless as the Angular modules run in the cockpit, into the element `host`. */
export async function startDevShell(host: HTMLElement, props: DevShellProps): Promise<void> {
  const application = await createApplication({ providers: [provideZonelessChangeDetection()] });
  const shell = createComponent(DevShellApp, { environmentInjector: application.injector, hostElement: host });
  shell.setInput('props', props);
  application.attachView(shell.hostView);
}
