// The two public interfaces the simulator plays, read from their OpenAPI files in `specs/`. The simulator checks every request
// against these files, and the contract test walks their operations, so a new operation in a newer copy cannot go unnoticed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { JSON_SCHEMA, load } from 'js-yaml';

const specsFolder = join(import.meta.dirname, '..', 'specs');

interface Schema {
  required?: string[];
  allOf?: Schema[];
  $ref?: string;
  properties?: Record<string, Schema>;
}

export interface OpenApiSpec {
  servers: { url: string }[];
  paths: Record<string, Record<string, { operationId: string; requestBody?: { content: { 'application/json': { schema: Schema } } } }>>;
  components: { schemas: Record<string, Schema> };
}

// The JSON schema of YAML keeps dates as text, which is what a request carries.
export const readSpec = (fileName: string): OpenApiSpec => load(readFileSync(join(specsFolder, fileName), 'utf8'), { schema: JSON_SCHEMA }) as OpenApiSpec;

export const bpmsSpec = readSpec('v1_1.yaml');
export const devShellSpec = readSpec('dev-shell-simulator-api.yaml');

export interface Operation {
  operationId: string;
  method: string;
  /** The path as the file writes it, with the base path of `servers` in front. */
  path: string;
  /** Names of the `{parameters}` of the path, in order. */
  parameterNames: string[];
  pattern: RegExp;
  /** Name of the schema of the request body, if the operation takes one. */
  bodySchema?: string;
}

const schemaNameOf = (reference: string) => reference.slice(reference.lastIndexOf('/') + 1);

export const operationsOf = (spec: OpenApiSpec): Operation[] =>
  Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) => {
      const fullPath = (spec.servers[0].url === '/' ? '' : spec.servers[0].url) + path;
      const reference = operation.requestBody?.content['application/json'].schema.$ref;
      return {
        operationId: operation.operationId,
        method: method.toUpperCase(),
        path: fullPath,
        parameterNames: [...fullPath.matchAll(/\{([^}]+)\}/g)].map((match) => match[1]),
        pattern: new RegExp('^' + fullPath.replace(/\{[^}]+\}/g, '([^/]+)') + '$'),
        bodySchema: reference && schemaNameOf(reference),
      };
    }),
  );

export const bpmsOperations = operationsOf(bpmsSpec);

// The files describe an OpenAPI 3.0 document, which has more keywords than JSON schema; the extra ones are only documentation here.
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema({ components: bpmsSpec.components }, 'bpms');

/** The fields a schema demands, with the ones of the schemas it is built from. */
export const requiredFieldsOf = (schemaName: string): string[] => {
  const collect = (schema: Schema): string[] => [
    ...(schema.required ?? []),
    ...(schema.allOf ?? []).flatMap(collect),
    ...(schema.$ref ? collect(bpmsSpec.components.schemas[schemaNameOf(schema.$ref)]) : []),
  ];
  return [...new Set(collect(bpmsSpec.components.schemas[schemaNameOf(schemaName)]))];
};

/** What the cockpit answers to a request which breaks the rules of its schema: one line which names each field. `undefined` if the body is fine. */
export const refusalOf = (schemaName: string, body: unknown): string | undefined => {
  const validate = ajv.getSchema(`bpms#/components/schemas/${schemaName}`)!;
  if (validate(body)) return undefined;
  const complaints = [...new Set((validate.errors ?? []).map((error) =>
    error.keyword === 'required'
      ? `'${[...error.instancePath.split('/').filter(Boolean), error.params.missingProperty].join('.')}' is missing`
      : `'${error.instancePath.split('/').filter(Boolean).join('.') || 'the body'}' is not valid`))];
  return `The request is not valid: ${complaints.join(', ')}.`;
};
