import angular from '@analogjs/vite-plugin-angular';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The dev shell is used from its source, so the dev server swaps it as well as the module's components.
const shellSource = fileURLToPath(new URL('../src/index.ts', import.meta.url));
const tsconfig = fileURLToPath(new URL('./tsconfig.json', import.meta.url));

export default defineConfig({
  plugins: [angular({ tsconfig, liveReload: true })],
  resolve: { alias: { '@acme/bc-dev-shell-angular': shellSource } },
  server: {
    host: '127.0.0.1',
    port: 5177,
    strictPort: true,
    hmr: { clientPort: 5177 },
    // The simulator (the one of the Vue dev shell tests) answers below /official-api and /dev-shell, the workflow module below /wm/<id>.
    proxy: { '/official-api': 'http://127.0.0.1:8082', '/dev-shell': 'http://127.0.0.1:8082', '/wm': 'http://127.0.0.1:8083' },
  },
});
