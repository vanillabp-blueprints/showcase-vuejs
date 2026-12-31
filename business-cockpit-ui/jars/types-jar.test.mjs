// Reads the constants back out of the class file, the way javac does it for a workflow module, and
// compares them with ui-uri-types.json. It needs no Java. Run it with: node --test jars/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { filesOfTypesJar } from './types-jar.mjs';

const uiUriTypes = JSON.parse(readFileSync(new URL('../packages/bc-types/ui-uri-types.json', import.meta.url), 'utf8'));
const javaPackage = 'com.example.cockpit.ui';
const path = 'com/example/cockpit/ui/UiUriTypes';

/** Knows only the entries of the constant pool a class with nothing but string constants has. */
function readClassFile(bytes) {
  let position = 0;
  const u1 = () => bytes.readUInt8((position += 1) - 1);
  const u2 = () => bytes.readUInt16BE((position += 2) - 2);
  const u4 = () => bytes.readUInt32BE((position += 4) - 4);
  const text = (length) => bytes.toString('latin1', position, (position += length));

  assert.equal(u4(), 0xcafebabe);
  position += 2;
  const javaVersion = u2() - 44;
  const pool = [undefined];
  for (let count = u2(); pool.length < count; ) {
    const tag = u1();
    if (tag === 1) pool.push(text(u2()));
    else if (tag === 7 || tag === 8) pool.push({ text: u2() });
    else if (tag === 10 || tag === 12) pool.push({ first: u2(), second: u2() });
    else assert.fail(`the constant pool holds an entry with the tag ${tag}`);
  }
  position += 2;
  const className = pool[pool[u2()].text];
  position += 4;
  const constants = {};
  for (let fields = u2(); fields > 0; fields -= 1) {
    position += 2;
    const name = pool[u2()];
    assert.equal(pool[u2()], 'Ljava/lang/String;');
    assert.equal(u2(), 1);
    assert.equal(pool[u2()], 'ConstantValue');
    assert.equal(u4(), 2);
    constants[name] = pool[pool[u2()].text];
  }
  return { javaVersion, className, constants };
}

test('the types jar holds one constant for each value of ui-uri-types.json', () => {
  const { jar } = filesOfTypesJar({ javaPackage, uiUriTypes });
  assert.deepEqual(Object.keys(jar), ['META-INF/MANIFEST.MF', `${path}.class`]);
  assert.deepEqual(readClassFile(jar[`${path}.class`]), {
    javaVersion: 17,
    className: path,
    constants: Object.fromEntries(uiUriTypes.map(({ name }) => [name, name])),
  });
});

test('the sources jar shows the same constants with their Javadoc', () => {
  const { sourcesJar } = filesOfTypesJar({ javaPackage, uiUriTypes });
  const source = sourcesJar[`${path}.java`].toString();
  for (const { name } of uiUriTypes) {
    assert.ok(source.includes(` */\n    public static final String ${name} = "${name}";\n`), `the constant ${name} with its Javadoc`);
  }
});

test('a list Java cannot hold is refused', () => {
  const build = (...names) => () =>
    filesOfTypesJar({ javaPackage, uiUriTypes: names.map((name) => ({ name, description: 'Any.' })) });
  assert.throws(build('class'), /'class' is no name Java accepts/);
  assert.throws(build('ES-MODULES'), /'ES-MODULES' is no name Java accepts/);
  assert.throws(build('9TO5'), /'9TO5' is no name Java accepts/);
  assert.throws(build('EXTERNAL', 'EXTERNAL'), /'EXTERNAL' stands twice/);
  assert.throws(() => filesOfTypesJar({ javaPackage, uiUriTypes: [{ name: 'EXTERNAL' }] }), /'EXTERNAL' has no description/);
  assert.throws(() => filesOfTypesJar({ javaPackage: 'com.my-company', uiUriTypes }), /'my-company' is no name/);
});
