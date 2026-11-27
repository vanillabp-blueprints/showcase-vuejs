import angular from '@analogjs/vite-plugin-angular';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The dev shell is used from its source, as in its own test app; the module's parts share the one Angular of the shell.
const shellSource = fileURLToPath(new URL('../../../packages/bc-dev-shell-angular/src/index.ts', import.meta.url));
const tsconfig = fileURLToPath(new URL('./tsconfig.json', import.meta.url));

export default defineConfig({
  plugins: [angular({ tsconfig, liveReload: true })],
  resolve: { alias: { '@acme/bc-dev-shell-angular': shellSource }, dedupe: ['@angular/core', '@angular/common', '@angular/platform-browser', '@angular/compiler', 'rxjs'] },
  server: {
    host: '127.0.0.1',
    port: 5179,
    strictPort: true,
    hmr: { clientPort: 5179 },
    fs: { strict: false },
    proxy: { '/official-api': 'http://127.0.0.1:8084', '/dev-shell': 'http://127.0.0.1:8084' },
  },
});
