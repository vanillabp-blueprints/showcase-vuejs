// The clients of a dev shell: the official GUI API and the dev shell simulator. A dev shell talks
// to no cockpit, so it has no client of the cockpit's own GUI API. Run it from a workspace folder.
import { defineConfig } from '@hey-api/openapi-ts';
import { clientOf } from './openapi-ts-clients.mjs';

export default defineConfig([clientOf('official-gui-api'), clientOf('dev-shell-simulator-api')]);
