// What a Maven repository expects: the path of a file, its checksums, a PUT, and a HEAD to ask first.
import { createHash } from 'node:crypto';

export const CHECKSUM_ALGORITHMS = { md5: 'md5', sha1: 'sha1', sha256: 'sha256', sha512: 'sha512' };

export function folderOfArtifact({ group, artifact }) {
  return `${group.split('.').join('/')}/${artifact}`;
}

/** The end of a file name says what the file is: `.jar`, `.pom` or `-sources.jar`. */
export function pathOfFile(coordinates, version, ending) {
  return `${folderOfArtifact(coordinates)}/${version}/${coordinates.artifact}-${version}${ending}`;
}

export function checksumsOf(content) {
  return Object.fromEntries(Object.entries(CHECKSUM_ALGORITHMS)
    .map(([extension, algorithm]) => [extension, createHash(algorithm).update(content).digest('hex')]));
}

function addressOf(repositoryUrl, path) {
  return new URL(path, repositoryUrl.endsWith('/') ? repositoryUrl : `${repositoryUrl}/`);
}

function authorizationOf({ username, password }) {
  if (!username) return {};
  return { Authorization: `Basic ${Buffer.from(`${username}:${password ?? ''}`).toString('base64')}` };
}

export async function isThere(repositoryUrl, path, credentials) {
  const answer = await fetch(addressOf(repositoryUrl, path), { method: 'HEAD', headers: authorizationOf(credentials) });
  if (answer.status === 404) return false;
  if (!answer.ok) throw new Error(`HEAD ${path} answered ${answer.status}`);
  return true;
}

export async function put(repositoryUrl, path, content, credentials) {
  const answer = await fetch(addressOf(repositoryUrl, path), {
    method: 'PUT',
    headers: authorizationOf(credentials),
    body: content,
  });
  if (!answer.ok) throw new Error(`PUT ${path} answered ${answer.status}`);
}
