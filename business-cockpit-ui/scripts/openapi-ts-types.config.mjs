// The types library needs the data types of the GUI API and no client.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@hey-api/openapi-ts';

const openApiFolder = resolve(fileURLToPath(import.meta.url), '../../build/openapi');

export default defineConfig({
  input: `${openApiFolder}/official-gui-api.yaml`,
  output: 'src/generated/official-gui-api',
  plugins: ['@hey-api/typescript'],
});
