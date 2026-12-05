import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// KIT_FOLDER lets the check point at another copy of the kit; VANILLABP_KIT_REFERENCE is a
// path-delimiter separated list of folders with the published @vanillabp/bc-module-kit and its
// repository (plan/checks/S81.sh fetches both into a temporary folder; it never runs their code).
const kitFolder = resolve(process.env.KIT_FOLDER ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
const minimumLength = 80;
// The types library is re-exported by the kit and written in the same words.
const typesFolder = join(kitFolder, '..', 'bc-types', 'src');

const filesBelow = (folder) => readdirSync(folder).flatMap((name) => {
  if (name === 'node_modules' || name === '.git') return [];
  const path = join(folder, name);
  return statSync(path).isDirectory() ? filesBelow(path) : [path];
});

const longLinesOf = (text) => text.split('\n')
  .map((line) => line.trim().replace(/\s+/g, ' '))
  .filter((line) => line.length >= minimumLength);

test('PKG-049 the kit carries no NOTICE of VanillaBP code and names nobody else as its author', () => {
  assert.equal(existsSync(join(kitFolder, 'NOTICE')), false);
  const pkg = JSON.parse(readFileSync(join(kitFolder, 'package.json'), 'utf8'));
  assert.equal(pkg.files.includes('NOTICE'), false);
  for (const file of filesBelow(kitFolder).filter((name) => !/LICENSE$/.test(name) && !name.endsWith('own-words.test.mjs'))) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /Phactum|VanillaBP Business Cockpit Module Kit/, file);
  }
});

test('PKG-049 no line of 80 characters or more of the kit is the same as in the VanillaBP kit', (context) => {
  const references = (process.env.VANILLABP_KIT_REFERENCE ?? '').split(':').filter(Boolean);
  if (references.length === 0) return context.skip('VANILLABP_KIT_REFERENCE is not set; sh plan/checks/S81.sh sets it');
  const known = new Set(references.flatMap(filesBelow).filter((name) => !/(LICENSE|NOTICE)$/.test(name))
    .flatMap((name) => longLinesOf(readFileSync(name, 'utf8'))));
  assert.notEqual(known.size, 0, 'the reference folders hold no file');
  const ours = [...filesBelow(kitFolder), ...(existsSync(typesFolder) ? filesBelow(typesFolder).filter((name) => !name.includes('generated')) : [])];
  const same = ours.filter((name) => !/(LICENSE|NOTICE)$/.test(name))
    .flatMap((name) => longLinesOf(readFileSync(name, 'utf8')).filter((line) => known.has(line)).map((line) => `${name.replace(`${kitFolder}/`, '')}: ${line}`));
  assert.deepEqual(same, []);
});
