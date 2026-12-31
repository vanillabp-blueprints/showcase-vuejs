// Writes a Java class which holds nothing but string constants, as source and as compiled class.
// The class file is written here, so the build of this repository needs no JDK. That is possible
// because such a class has no code apart from its private constructor. The format is chapter 4 of
// the Java Virtual Machine Specification.

const PUBLIC_STATIC_FINAL = 0x0019;
const PRIVATE = 0x0002;
const PUBLIC_FINAL_SUPER = 0x0031;
// Java 17. It is the oldest Java a workflow module runs on: modules on VanillaBP 2 need Java 21,
// and modules still on VanillaBP 1 can run on 17. A newer Java reads this class as well, an older
// one refuses it. Constants gain nothing from a higher number, it would only shut modules out
const CLASS_FILE_VERSION = 61;

const u1 = (value) => Buffer.from([value]);
const u2 = (value) => {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value);
  return bytes;
};
const u4 = (value) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};

const RESERVED = new Set(
  ('abstract assert boolean break byte case catch char class const continue default do double else enum extends ' +
    'false final finally float for goto if implements import instanceof int interface long native new null package ' +
    'private protected public return short static strictfp super switch synchronized this throw throws transient ' +
    'true try void volatile while _').split(' '),
);

const isJavaName = (name) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name) && !RESERVED.has(name);

/** Only what is a Java name and plain ASCII, so the bytes in the class file are right. */
function check({ packageName, className, constants }) {
  const names = constants.map(({ name }) => name);
  const wrong = [...packageName.split('.'), className, ...names].find((name) => !isJavaName(name));
  if (wrong !== undefined) throw new Error(`'${wrong}' is no name Java accepts`);
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice) throw new Error(`'${twice}' stands twice in the list`);
  for (const { name, value } of constants) {
    if (!/^[\x20-\x7e]+$/.test(value)) throw new Error(`the value of '${name}' is empty or holds a character outside of plain ASCII`);
  }
}

// Javadoc is HTML, and javac reads a backslash with a u as a character code even inside a comment
const CHARACTERS_WITH_A_MEANING = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '@': '&#64;', '\\': '&#92;', '*/': '*&#47;' };
const javadoc = (text) =>
  `/** ${text.trim().replace(/\s+/g, ' ').replace(/\*\/|[&<>@\\]/g, (found) => CHARACTERS_WITH_A_MEANING[found])} */`;

const literal = (text) => `"${text.replace(/[\\"]/g, '\\$&')}"`;

export function sourceOf({ packageName, className, description, constants }) {
  check({ packageName, className, constants });
  const withoutDescription = constants.find((constant) => !constant.description?.trim());
  if (withoutDescription) throw new Error(`'${withoutDescription.name}' has no description`);
  const fields = constants.map(
    ({ name, value, description: text }) =>
      `    ${javadoc(text)}\n    public static final String ${name} = ${literal(value)};\n\n`,
  );
  return `package ${packageName};\n\n${javadoc(description)}\npublic final class ${className} {\n\n${fields.join('')}    private ${className}() {\n    }\n\n}\n`;
}

export function classFileOf({ packageName, className, constants }) {
  check({ packageName, className, constants });
  const pool = [];
  const indexes = new Map();
  // Each entry once. An index is a position in the pool, and the first one is 1
  const entry = (key, bytes) => {
    if (!indexes.has(key)) {
      pool.push(bytes);
      indexes.set(key, pool.length);
    }
    return indexes.get(key);
  };
  const utf8 = (text) => entry(`utf8 ${text}`, Buffer.concat([u1(1), u2(text.length), Buffer.from(text, 'latin1')]));
  const type = (name) => entry(`class ${name}`, Buffer.concat([u1(7), u2(utf8(name))]));
  const string = (text) => entry(`string ${text}`, Buffer.concat([u1(8), u2(utf8(text))]));
  const attribute = (name, content) => Buffer.concat([u2(utf8(name)), u4(content.length), content]);

  const thisClass = type(`${packageName.replaceAll('.', '/')}/${className}`);
  const object = type('java/lang/Object');
  const constructor = entry('nameAndType <init>', Buffer.concat([u1(12), u2(utf8('<init>')), u2(utf8('()V'))]));
  const constructorOfObject = entry('method Object.<init>', Buffer.concat([u1(10), u2(object), u2(constructor)]));

  const fields = constants.map(({ name, value }) =>
    Buffer.concat([
      u2(PUBLIC_STATIC_FINAL),
      u2(utf8(name)),
      u2(utf8('Ljava/lang/String;')),
      u2(1),
      attribute('ConstantValue', u2(string(value))),
    ]),
  );
  // aload_0, invokespecial Object.<init>, return
  const instructions = Buffer.concat([u1(0x2a), u1(0xb7), u2(constructorOfObject), u1(0xb1)]);
  const code = Buffer.concat([u2(1), u2(1), u4(instructions.length), instructions, u2(0), u2(0)]);
  const method = Buffer.concat([u2(PRIVATE), u2(utf8('<init>')), u2(utf8('()V')), u2(1), attribute('Code', code)]);
  const sourceFile = attribute('SourceFile', u2(utf8(`${className}.java`)));

  // The pool comes first in the file, but it is complete only now
  return Buffer.concat([
    u4(0xcafebabe), u2(0), u2(CLASS_FILE_VERSION),
    u2(pool.length + 1), ...pool,
    u2(PUBLIC_FINAL_SUPER), u2(thisClass), u2(object), u2(0),
    u2(fields.length), ...fields,
    u2(1), method,
    u2(1), sourceFile,
  ]);
}
