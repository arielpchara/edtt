import fs from 'fs';
import os from 'os';
import path from 'path';
import { readPackageVersion } from '../../../adapters/cli/packageVersion';

describe('readPackageVersion', () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reditor-version-'));
    file = path.join(dir, 'package.json');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('returns the version field', () => {
    fs.writeFileSync(file, JSON.stringify({ version: '1.2.3' }));
    expect(readPackageVersion(file)).toBe('1.2.3');
  });

  it('throws when the version field is missing', () => {
    fs.writeFileSync(file, JSON.stringify({ name: 'reditor' }));
    expect(() => readPackageVersion(file)).toThrow('No version found');
  });

  it('throws when the file does not exist', () => {
    expect(() => readPackageVersion(file)).toThrow();
  });
});
