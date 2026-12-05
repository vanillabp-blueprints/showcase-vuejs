// Builds the conformance test of the VanillaBP module kit into ./dist, the folder `simulator.ts` serves the
// three conformance modules from and `test/conformance.spec.ts` runs `cockpit.test.js` from.
// The kit is taken at the commit npm names for the version this cockpit's module kit covers.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const KIT_VERSION = '0.1.0-snapshot.6';
const KIT_REPOSITORY = 'https://github.com/vanillabp/business-cockpit-module-kit.git';
const distFolder = join(import.meta.dirname, 'dist');
const builtMarker = join(distFolder, '.kit-version');

const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] });

const isBuilt = () => existsSync(builtMarker) && readFileSync(builtMarker, 'utf8') === KIT_VERSION;

if (!isBuilt()) {
  const gitHead = execFileSync('npm', ['view', `@vanillabp/bc-module-kit@${KIT_VERSION}`, 'gitHead'], { encoding: 'utf8' }).trim();
  // The repository is downloaded code: it is cloned into a new, empty folder and nothing runs with it as the working directory of this script.
  const parent = mkdtempSync(join(tmpdir(), 'bc-module-kit-'));
  const kit = join(parent, 'kit');
  try {
    run('git', ['clone', '--quiet', KIT_REPOSITORY, kit], parent);
    run('git', ['-C', kit, 'checkout', '--quiet', gitHead], parent);
    for (const script of ['ci', 'run build:examples', 'run build:conformance']) run('npm', script.split(' '), kit);
    rmSync(distFolder, { recursive: true, force: true });
    cpSync(join(kit, 'dist', 'conformance'), distFolder, { recursive: true });
    writeFileSync(builtMarker, KIT_VERSION);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}
console.log('The conformance test of the kit ' + KIT_VERSION + ' is in ' + distFolder);
