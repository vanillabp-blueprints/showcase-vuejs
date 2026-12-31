// What lies in the types jar and in its sources jar. The types jar gives the Java side of a workflow
// module the values of ui-uri-type this user interface understands. This repository decides them, so
// it also writes the Java class. The sources jar is there so that an IDE shows the descriptions.
import { classFileOf, sourceOf } from './java-constants.mjs';

const CLASS_NAME = 'UiUriTypes';
const MANIFEST = { 'META-INF/MANIFEST.MF': Buffer.from('Manifest-Version: 1.0\r\n\r\n') };

/**
 * Takes the content of ui-uri-types.json. Returns the files of both jars, as the path in the jar and
 * its content. The caller zips them.
 */
export function filesOfTypesJar({ javaPackage, uiUriTypes }) {
  const description = {
    packageName: javaPackage,
    className: CLASS_NAME,
    description: 'The values of ui-uri-type this cockpit user interface understands.',
    // the name of a type is also the value a workflow module reports
    constants: uiUriTypes.map(({ name, description: text }) => ({ name, value: name, description: text })),
  };
  const path = `${javaPackage.replaceAll('.', '/')}/${CLASS_NAME}`;
  return {
    jar: { ...MANIFEST, [`${path}.class`]: classFileOf(description) },
    sourcesJar: { ...MANIFEST, [`${path}.java`]: Buffer.from(sourceOf(description)) },
  };
}
