// How a client is generated from one OpenAPI file of build/openapi. The configurations of the
// workspaces name the files they need; the client lands in the src/generated folder of the
// workspace it runs in, which Git ignores.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const openApiFolder = resolve(fileURLToPath(import.meta.url), '../../build/openapi');

export const clientOf = (name) => ({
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
