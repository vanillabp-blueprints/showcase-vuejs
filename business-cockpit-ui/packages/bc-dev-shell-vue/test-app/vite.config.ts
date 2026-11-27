import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The dev shell is used from its source, so the dev server swaps it as well as the module's components.
const shellSource = fileURLToPath(new URL('../src/index.ts', import.meta.url));

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@acme/bc-dev-shell-vue': shellSource } },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    hmr: { clientPort: 5174 },
    // The simulator answers below /official-api and /dev-shell, the workflow module below /wm/<id>, so the page calls both on its own origin.
    proxy: { '/official-api': 'http://127.0.0.1:8082', '/dev-shell': 'http://127.0.0.1:8082', '/wm': 'http://127.0.0.1:8083' },
  },
});
