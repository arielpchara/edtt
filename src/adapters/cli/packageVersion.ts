import fs from 'fs';

export const readPackageVersion = (packageJsonPath: string): string => {
  const pkg: unknown = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  if (
    typeof pkg === 'object' &&
    pkg !== null &&
    'version' in pkg &&
    typeof pkg.version === 'string'
  ) {
    return pkg.version;
  }
  throw new Error(`No version found in ${packageJsonPath}`);
};
