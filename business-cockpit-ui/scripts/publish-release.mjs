// Publishes every public package with the version it has. A release gets the dist-tag latest. A version for trying something
// out, such as 1.4.0-snapshot.7, gets the dist-tag next. "npm run publish:release" builds first.
import { fileURLToPath } from 'node:url';
import semver from 'semver';
import { npmIn, publicPackagesOf, publishPackage, refuseWhatIsNotBuilt, repositoryRoot, versionOf } from './npm-packages.mjs';

export const publishRelease = ({ folder = repositoryRoot, npm = npmIn(folder) } = {}) => {
  const version = versionOf(folder);
  if (version.endsWith('-SNAPSHOT')) {
    throw new Error(`${version} is a snapshot. Publish it with "npm run publish:snapshot", or set a release version with "npm run set-version".`);
  }
  const packages = publicPackagesOf(folder);
  refuseWhatIsNotBuilt(folder, packages);
  for (const one of packages) publishPackage(npm, one, version, semver.prerelease(version) ? 'next' : 'latest');
};

if (process.argv[1] === fileURLToPath(import.meta.url)) publishRelease();
