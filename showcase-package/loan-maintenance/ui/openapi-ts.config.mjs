// How `npm run generate:client` writes the client of the process driver: @hey-api/openapi-ts reads
// the OpenAPI file of the driver, which lives in its Maven module, and writes TypeScript to
// src/generated/process-driver. Nobody writes a call with a path by hand.
import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
  input: '../test-driver/src/main/resources/loan-maintenance/openapi/process-driver.yaml',
  output: 'src/generated/process-driver',
  plugins: [
    { name: '@hey-api/client-fetch', throwOnError: true, exportFromIndex: true },
    '@hey-api/typescript',
    {
      name: '@hey-api/sdk',
      // One class per tag, named like the Java client: the tag `process-driver` becomes ProcessDriverApi.
      operations: { strategy: 'byTags', containerName: '{{name}}Api', methods: 'instance' },
      paramsStructure: 'flat',
      responseStyle: 'data',
    },
  ],
});
