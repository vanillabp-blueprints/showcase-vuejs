// Builds the Angular test module ahead of time with the Angular CLI, then writes bc-manifest.json
// from the list of outputs the CLI wrote (browser-stats.json).
import { spawnSync } from 'node:child_process';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeManifest } from '../write-manifest.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
const outDir = join(folder, 'dist');
const entries = JSON.parse(readFileSync(join(folder, 'bc-entries.json'), 'utf8'));

rmSync(outDir, { recursive: true, force: true });
writeFileSync(join(folder, 'src/build-id.ts'), `export const BUILD_ID = '${Date.now().toString(36)}';\n`);

const ng = spawnSync(join(folder, 'node_modules/.bin/ng'), ['build'], { cwd: folder, stdio: 'inherit' });
if (ng.status !== 0) process.exit(ng.status ?? 1);

renameSync(join(outDir, 'browser-stats.json'), join(folder, 'meta.json'));
const metafile = JSON.parse(readFileSync(join(folder, 'meta.json'), 'utf8'));
writeManifest({ metafile, outputBase: outDir, outDir, entries, sourceBase: folder });
