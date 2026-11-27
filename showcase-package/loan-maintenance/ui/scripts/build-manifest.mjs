// Writes dist/micro-frontends/bc-manifest.json, the manifest of the parts of this module. The
// module has no part for the cockpit yet (its page "Process driver" is for the dev shell only), so
// the manifest lists no entry. The cockpit still asks the module for it, and a manifest without
// entries tells it that the module brings nothing, where a missing file would be an error.
//
// A later story which adds a part builds the entries and the manifest the way loan-approval/ui
// does (scripts/build-micro-frontends.mjs).
//
// Usage: node scripts/build-manifest.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createManifest } from '@acme/bc-module-kit';

const projectDir = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(join(projectDir, 'package.json'), 'utf8'));
const outdir = join(projectDir, 'dist', 'micro-frontends');

mkdirSync(outdir, { recursive: true });
const manifest = createManifest({ entries: {}, buildVersion: version, buildTimestamp: new Date() });
writeFileSync(join(outdir, 'bc-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
