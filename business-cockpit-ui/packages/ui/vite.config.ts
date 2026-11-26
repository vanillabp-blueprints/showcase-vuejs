import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

// The backend names this address, so the dev server must not move to another port.
const devServerPort = 5173;

export default defineConfig({
  plugins: [vue()],
  base: '/',
  // An unknown path gets index.html, as the nginx image does.
  appType: 'spa',
  server: {
    // Without a host Vite may listen on ::1 only, which the backend does not try.
    host: '127.0.0.1',
    port: devServerPort,
    strictPort: true,
    // The gateway of the backend forwards no WebSocket, so the hot reload connects here directly.
    hmr: { clientPort: devServerPort },
  },
  build: {
    // The backend serves every file below /assets/ without a login and index.html for the rest.
    assetsDir: 'assets',
  },
});
