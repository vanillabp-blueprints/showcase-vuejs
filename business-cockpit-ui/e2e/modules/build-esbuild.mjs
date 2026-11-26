// Builds a test module with esbuild: one file per entry with the hash of its content in the name,
// the manifest from esbuild's metafile, and the metafile next to the module for bc-check-entries.
// Usage: node build-esbuild.mjs <module folder>
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeManifest } from './write-manifest.mjs';

const folder = resolve(process.argv[2]);
// The module installs its own bundler and framework, so they are found from its folder.
const fromModule = createRequire(join(folder, 'package.json'));
const { build } = await import(pathToFileURL(fromModule.resolve('esbuild')).href);
const entries = JSON.parse(readFileSync(join(folder, 'bc-entries.json'), 'utf8'));
const outDir = join(folder, 'dist');

const vueFiles = {
  name: 'vue-files',
  async setup(build) {
    const { parse, compileScript } = await import(pathToFileURL(fromModule.resolve('vue/compiler-sfc')).href);
    build.onLoad({ filter: /\.vue$/ }, (args) => {
      const { descriptor, errors } = parse(readFileSync(args.path, 'utf8'), { filename: args.path });
      if (errors.length > 0) return { errors: errors.map((error) => ({ text: error.message })) };
      const script = compileScript(descriptor, { id: args.path, inlineTemplate: true });
      return { contents: script.content, loader: script.lang === 'ts' ? 'ts' : 'js', resolveDir: folder };
    });
  },
};

rmSync(outDir, { recursive: true, force: true });
writeFileSync(join(folder, 'src/build-id.js'), `export const BUILD_ID = '${Date.now().toString(36)}';\n`);

const result = await build({
  absWorkingDir: folder,
  entryPoints: Object.fromEntries(Object.entries(entries).map(([name, source]) => [name, source])),
  entryNames: 'entries/[name]-[hash]',
  chunkNames: 'chunks/[name]-[hash]',
  outdir: outDir,
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  metafile: true,
  jsx: 'automatic',
  plugins: [vueFiles],
  define: {
    'process.env.NODE_ENV': '"production"',
    __VUE_OPTIONS_API__: 'false',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
});

writeFileSync(join(folder, 'meta.json'), JSON.stringify(result.metafile));
writeManifest({ metafile: result.metafile, outputBase: folder, outDir, entries, sourceBase: folder });
