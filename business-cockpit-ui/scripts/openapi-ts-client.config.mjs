// The clients of the cockpit's user interface: the GUI API of the cockpit and the official GUI API.
// Run it from a workspace folder.
import { defineConfig } from '@hey-api/openapi-ts';
import { clientOf } from './openapi-ts-clients.mjs';

export default defineConfig([clientOf('official-gui-api'), clientOf('cockpit-gui-api')]);
