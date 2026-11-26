import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [vue()],
  base: '/',
  build: {
    // The backend serves every file below /assets/ without a login and index.html for the rest.
    assetsDir: 'assets',
  },
});
