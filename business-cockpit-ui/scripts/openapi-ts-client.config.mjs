// The configuration of the GUI API client. Run it from a workspace folder: the client lands in
// that workspace's src/generated folder, which Git ignores.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@hey-api/openapi-ts';

const openApiFolder = resolve(fileURLToPath(import.meta.url), '../../build/openapi');

const clientOf = (name) => ({
  input: `${openApiFolder}/${name}.yaml`,
  output: `src/generated/${name}`,
  plugins: [
    // An answer which is not a success throws. The index also exports the client.
    { name: '@hey-api/client-fetch', throwOnError: true, exportFromIndex: true },
    '@hey-api/typescript',
    {
      name: '@hey-api/sdk',
      // One class per tag: the tag `officialTasklist` becomes OfficialTasklistApi.
      operations: { strategy: 'byTags', containerName: '{{name}}Api', methods: 'instance' },
      // A method takes one object with all parameters, the body under the name of its schema.
      paramsStructure: 'flat',
      // A method returns the data of the answer, not the answer.
      responseStyle: 'data',
    },
  ],
});

export default defineConfig([clientOf('official-gui-api'), clientOf('cockpit-gui-api')]);
