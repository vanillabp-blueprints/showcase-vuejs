import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { hotReloadPortOf } from './hotReloadPort.ts';

// The backend names this address, so the dev server must not move to another port.
const devServerPort = 5173;
// In a dev container the browser outside reaches the dev server at this port plus HOST_PORTOFFSET.
const outsidePort = hotReloadPortOf(devServerPort, process.env);

export default defineConfig({
  plugins: [vue()],
  base: '/',
  // An unknown path gets index.html, as the nginx image does.
  appType: 'spa',
  server: {
    // Listen on every interface, so a port forward of the dev container reaches it. The backend
    // tries 127.0.0.1, which this includes; Vite alone may listen on ::1 only.
    host: '0.0.0.0',
    port: devServerPort,
    strictPort: true,
    // The gateway of the backend forwards no WebSocket, so the hot reload connects here directly.
    hmr: { clientPort: outsidePort },
  },
  build: {
    // The backend serves every file below /assets/ without a login and index.html for the rest.
    assetsDir: 'assets',
  },
});
