import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';

const uiFolder = join(import.meta.dirname, '../..');
const backendFolder = join(uiFolder, '../business-cockpit-backend');
const composeFile = join(backendFolder, 'docker-compose.yaml');

export const cockpitAddress = 'http://localhost:8080';
export const modulesAddress = 'http://localhost:4173';
const nginxContainer = 'business-cockpit-ui-live';

// The blueprint applications run beside the cockpit, which has port 8080.
export const blueprintPort = 8090;
export const blueprintAddress = `http://localhost:${blueprintPort}`;
const blueprintsRepository = 'https://github.com/vanillabp-blueprints/blueprints.git';
// A checkout of the blueprints: `BC_BLUEPRINTS` names one, otherwise the test clones the repository once into a folder Git ignores.
const blueprintsFolder = process.env.BC_BLUEPRINTS ?? join(uiFolder, 'e2e/live/blueprints');
// The blueprints depend on snapshots of VanillaBP and of the Business Cockpit (Maven Central, no token); the file adds the repository for plugins too.
const mavenSettings = join(uiFolder, 'e2e/live/maven-settings.xml');
// The user of Q-BPMS-API-USER in application-local.yaml.
const bpmsApiUser = { name: 'bpms-api', password: 'local-bpms-api-password' };

/** The running parts of the test, started in this order and stopped in the opposite order. */
export class RunningCockpit {
  private readonly processes: ChildProcess[] = [];
  private readonly byName = new Map<string, ChildProcess>();

  constructor(private readonly logFolder: string) {}

  /** MongoDB, Keycloak and Mailpit of the backend's docker-compose.yaml. */
  async startServices(): Promise<void> {
    // No data of an earlier run: the lists of the test count what the test reports.
    execFileSync('docker', ['compose', '-f', composeFile, 'down', '-v'], { stdio: 'inherit' });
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

  /**
   * A blueprint application of the Business Cockpit, for example `cockpit-user-task-application`, as its README says under "Running it", but
   * reporting to this cockpit: another port (the cockpit has 8080), the BPMS API user, and the address the cockpit reaches the module at.
   */
  async startBlueprint(application: string): Promise<void> {
    if (!existsSync(join(blueprintsFolder, 'blueprints-cockpit'))) {
      execFileSync('git', ['clone', '--depth', '1', blueprintsRepository, blueprintsFolder], { stdio: 'inherit' });
    }
    const settings = [
      `--server.port=${blueprintPort}`,
      `--vanillabp.cockpit.rest.base-url=${cockpitAddress}`,
      `--vanillabp.cockpit.rest.authentication.username=${bpmsApiUser.name}`,
      `--vanillabp.cockpit.rest.authentication.password=${bpmsApiUser.password}`,
      `--vanillabp.workflow-modules.loan-approval.cockpit.workflow-module-uri=${blueprintAddress}/loan-approval`,
      `--loan-approval.cockpit.base-url=${cockpitAddress}`,
    ];
    const folder = join(blueprintsFolder, 'blueprints-cockpit', application, 'springboot');
    this.start(application, 'mvn', ['-B', '-s', mavenSettings, 'spring-boot:run', `-Dspring-boot.run.arguments=${settings.join(' ')}`], folder);
    await waitFor(application, `${blueprintAddress}/loan-approval/bc-manifest.json`, 600);
  }

  /** Ends the blueprint application, so that the next one reports the module under the same id. */
  stopBlueprint(application: string): void {
    this.end(this.byName.get(application));
    this.byName.delete(application);
  }

  stop(): void {
    // Maven starts the application as a child: the whole group ends.
    const started = this.processes.reverse();
    for (const process of started) this.end(process);
    // A process which has not ended after a graceful stop is killed: nothing may stay running.
    execFileSync('sleep', ['10']);
    for (const process of started) this.end(process, 'SIGKILL');
    execFileSync('docker', ['rm', '-f', nginxContainer], { stdio: 'ignore' });
    execFileSync('docker', ['compose', '-f', composeFile, 'down', '-v'], { stdio: 'inherit' });
  }

  private end(process: ChildProcess | undefined, signal: NodeJS.Signals = 'SIGTERM'): void {
    if (process?.pid) try { globalThis.process.kill(-process.pid, signal); } catch { /* ended already */ }
  }

  private start(name: string, command: string, args: string[], cwd: string, env: Record<string, string> = {}): void {
    mkdirSync(this.logFolder, { recursive: true });
    const log = openSync(join(this.logFolder, `${name}.log`), 'w');
    const started = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', log, log], detached: true });
    this.processes.push(started);
    this.byName.set(name, started);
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
