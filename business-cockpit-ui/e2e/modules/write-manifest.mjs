// Writes bc-manifest.json from the list of outputs a bundler wrote. Used by every test module.
import { writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { createManifest, MANIFEST_FILE_NAME } from '@acme/bc-module-kit';

/**
 * @param {object} options
 * @param {{ outputs: Record<string, { entryPoint?: string }> }} options.metafile the metafile of esbuild or `browser-stats.json` of the Angular CLI
 * @param {string} options.outputBase the folder the keys of `outputs` are relative to
 * @param {string} options.outDir the folder of the manifest
 * @param {Record<string, string>} options.entries entry name to its source file, relative to `sourceBase`
 * @param {string} options.sourceBase the folder `entryPoint` is relative to
 */
export function writeManifest({ metafile, outputBase, outDir, entries, sourceBase }) {
  const fileOfEntry = {};
  for (const [name, source] of Object.entries(entries)) {
    const wanted = resolve(sourceBase, source);
    const output = Object.entries(metafile.outputs).find(
      ([, details]) => details.entryPoint !== undefined && resolve(sourceBase, details.entryPoint) === wanted,
    );
    if (!output) throw new Error(`The build wrote no file for the entry ${name} (${source}).`);
    fileOfEntry[name] = relative(outDir, resolve(outputBase, output[0]));
  }
  const manifest = createManifest({ entries: fileOfEntry, buildVersion: '0.1.0-SNAPSHOT' });
  writeFileSync(join(outDir, MANIFEST_FILE_NAME), JSON.stringify(manifest, null, 2));
}
