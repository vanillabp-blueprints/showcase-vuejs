import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The dev shell is used from its source, as in its own test app; the module's parts share the one Vue of the shell.
const shellSource = fileURLToPath(new URL('../../../packages/bc-dev-shell-vue/src/index.ts', import.meta.url));

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@acme/bc-dev-shell-vue': shellSource }, dedupe: ['vue'] },
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
    hmr: { clientPort: 5175 },
    fs: { strict: false },
    proxy: { '/official-api': 'http://127.0.0.1:8084', '/dev-shell': 'http://127.0.0.1:8084' },
  },
});
