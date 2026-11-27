// A small Maven repository for the machine: PUT stores a file below the folder, HEAD and GET read
// it back. With a user name and password it asks for Basic credentials, like a company repository.
// Start it with `npm run local:maven-repository`.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function isAuthorized(request, { username, password }) {
  if (!username) return true;
  const expected = `Basic ${Buffer.from(`${username}:${password ?? ''}`).toString('base64')}`;
  return request.headers.authorization === expected;
}

function fileOf(folder, request) {
  const relative = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  const file = join(folder, relative);
  return file.startsWith(folder) ? file : undefined;
}

function answerer(folder, credentials) {
  return async (request, response) => {
    const file = fileOf(folder, request);
    if (!file) return response.writeHead(400).end();
    if (!isAuthorized(request, credentials)) return response.writeHead(401).end();
    if (request.method === 'PUT') {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.concat(chunks));
      return response.writeHead(201).end();
    }
    if (request.method === 'HEAD' || request.method === 'GET') {
      if (!existsSync(file)) return response.writeHead(404).end();
      return response.writeHead(200).end(request.method === 'GET' ? readFileSync(file) : undefined);
    }
    return response.writeHead(405).end();
  };
}

export function startLocalMavenRepository({ folder, port = 0, username, password }) {
  const server = createServer(answerer(resolve(folder), { username, password }));
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({
    url: `http://127.0.0.1:${server.address().port}/`,
    close: () => new Promise((closed) => { server.close(closed); server.closeAllConnections(); }),
  })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repository = await startLocalMavenRepository({
    folder: process.env.MAVEN_REPOSITORY_FOLDER ?? 'build/maven-repository',
    port: Number(process.env.MAVEN_REPOSITORY_PORT ?? 8082),
    username: process.env.MAVEN_REPOSITORY_USERNAME,
    password: process.env.MAVEN_REPOSITORY_PASSWORD,
  });
  console.log(`Maven repository at ${repository.url}`);
}
