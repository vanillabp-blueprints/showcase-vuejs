// Builds what the browser tests load into the cockpit: the three test modules in e2e/modules, each with a lock file of its
// own, and the conformance test of the VanillaBP module kit. Run it once after `npm run build`, and again after a change of
// one of the modules.
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const run = (command, args, cwd = root) => execFileSync(command, args, { cwd, stdio: 'inherit' });

for (const module of ['vue-module', 'react-module', 'angular-module']) {
  const folder = join(root, 'e2e/modules', module);
  run('npm', ['ci'], folder);
  run('npm', ['run', 'build'], folder);
}
run('node', ['e2e/conformance/build.mjs']);
