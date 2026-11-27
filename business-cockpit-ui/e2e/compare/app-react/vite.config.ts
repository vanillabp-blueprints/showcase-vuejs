import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The dev shell is used from its source, as in its own test app; the module's parts share the one React of the shell.
const shellSource = fileURLToPath(new URL('../../../packages/bc-dev-shell-react/src/index.ts', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@acme/bc-dev-shell-react': shellSource }, dedupe: ['react', 'react-dom'] },
  server: {
    host: '127.0.0.1',
    port: 5178,
    strictPort: true,
    hmr: { clientPort: 5178 },
    fs: { strict: false },
    proxy: { '/official-api': 'http://127.0.0.1:8084', '/dev-shell': 'http://127.0.0.1:8084' },
  },
});
