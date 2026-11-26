import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const keysOf = async (folder, file) => {
  const exported = Object.values(await import(pathToFileURL(join(folder, file)).href));
  return Object.keys(exported[0]);
};

// The files of the other languages must have every key of the file of the default language.
export const missingKeys = async (folder, defaultLanguage) => {
  const files = readdirSync(folder).filter((file) => file.endsWith('.ts')).sort();
  const defaultKeys = await keysOf(folder, `${defaultLanguage}.ts`);
  const missing = [];
  for (const file of files.filter((file) => basename(file, '.ts') !== defaultLanguage)) {
    const keys = await keysOf(folder, file);
    missing.push(...defaultKeys.filter((key) => !keys.includes(key)).map((key) => ({ file, key })));
  }
  return missing;
};

const [folder = fileURLToPath(new URL('../packages/ui/src/locales', import.meta.url)), defaultLanguage = 'en'] =
  process.argv.slice(2);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const missing = await missingKeys(folder, defaultLanguage);
  for (const { file, key } of missing) console.error(`${file} misses the key ${key}`);
  process.exit(missing.length === 0 ? 0 : 1);
}
