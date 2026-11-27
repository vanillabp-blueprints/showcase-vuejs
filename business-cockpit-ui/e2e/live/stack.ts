import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';

const uiFolder = join(import.meta.dirname, '../..');
const backendFolder = join(uiFolder, '../business-cockpit-backend');
const composeFile = join(backendFolder, 'docker-compose.yaml');

export const cockpitAddress = 'http://localhost:8080';
export const modulesAddress = 'http://localhost:4173';
const nginxContainer = 'business-cockpit-ui-live';

/** The running parts of the test, started in this order and stopped in the opposite order. */
export class RunningCockpit {
  private readonly processes: ChildProcess[] = [];

  constructor(private readonly logFolder: string) {}

  /** MongoDB, Keycloak and Mailpit of the backend's docker-compose.yaml. */
  async startServices(): Promise<void> {
    execFileSync('docker', ['compose', '-f', composeFile, 'up', '-d', '--wait'], { stdio: 'inherit' });
    await waitFor('Keycloak', 'http://localhost:8180/realms/business-cockpit', 180);
  }

  /** The image of the user interface, as a deployment runs it: the backend passes unknown paths to port 8081. */
  startNginxImage(): void {
    execFileSync('npm', ['run', 'build', '--workspace', 'packages/ui'], { cwd: uiFolder, stdio: 'inherit' });
    execFileSync('docker', ['build', '-q', '-t', nginxContainer, '-f', 'docker/Dockerfile', '.'], { cwd: uiFolder, stdio: 'inherit' });
    execFileSync('docker', ['rm', '-f', nginxContainer], { stdio: 'ignore' });
    execFileSync('docker', ['run', '-d', '--name', nginxContainer, '-p', '8081:80', nginxContainer], { stdio: 'inherit' });
  }

  /** The conformance modules of the kit, served as `serve.mjs` of the kit does. */
  startModules(): void {
    this.start('modules', 'node', ['serve.mjs'], join(uiFolder, 'e2e/conformance/dist'), { PORT: '4173' });
  }

  async startBackend(): Promise<void> {
    this.start('backend', 'mvn', ['-o', '-B', 'spring-boot:run', '-pl', 'application', '-Dspring-boot.run.profiles=local'], backendFolder);
    await waitFor('the backend', `${cockpitAddress}/gui/api/v1/app/info`, 180, [200, 401]);
  }

  stop(): void {
    // Maven starts the application as a child: the whole group ends.
    for (const process of this.processes.reverse()) if (process.pid) try { globalThis.process.kill(-process.pid, 'SIGTERM'); } catch { /* ended already */ }
    execFileSync('docker', ['rm', '-f', nginxContainer], { stdio: 'ignore' });
    execFileSync('docker', ['compose', '-f', composeFile, 'down'], { stdio: 'inherit' });
  }

  private start(name: string, command: string, args: string[], cwd: string, env: Record<string, string> = {}): void {
    mkdirSync(this.logFolder, { recursive: true });
    const log = openSync(join(this.logFolder, `${name}.log`), 'w');
    this.processes.push(spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', log, log], detached: true }));
    closeSync(log);
  }
}

const waitFor = async (what: string, address: string, seconds: number, accepted = [200]): Promise<void> => {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    try {
      if (accepted.includes((await fetch(address, { redirect: 'manual' })).status)) return;
    } catch { /* not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${what} did not answer at ${address} within ${seconds} seconds`);
};
