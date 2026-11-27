import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// The cockpit user interface on a port of its own, with the simulator of the conformance test as its backend.
const simulator = 'http://127.0.0.1:8085';

export default defineConfig({
  root: fileURLToPath(new URL('../../packages/ui', import.meta.url)),
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true,
    hmr: { clientPort: 5180 },
    proxy: { '/gui': simulator, '/wm': simulator },
  },
});
