import { VscodeLink } from '../../../src/core/vscode';
import { buildDocumentUri, isAncestor, toUriPath } from '../documentUri';

const link: VscodeLink = {
  kind: 'ssh',
  target: 'demo@10.0.0.5',
  sshPort: 2222,
  remotePort: 3000,
  useTls: false,
};

describe('buildDocumentUri', () => {
  it('shows the host and keeps the link in the query', () => {
    expect(buildDocumentUri(link, '/etc/app.conf')).toEqual({
      scheme: 'reditor',
      authority: '10.0.0.5',
      path: '/etc/app.conf',
      query: 'target=demo@10.0.0.5&sshPort=2222&port=3000',
    });
  });

  it('brackets IPv6 hosts', () => {
    expect(buildDocumentUri({ ...link, target: 'demo@fe80::1' }, '/a').authority).toBe('[fe80::1]');
  });

  it('uses localhost for a local link', () => {
    const local: VscodeLink = { kind: 'local', port: 8080, useTls: false };
    expect(buildDocumentUri(local, '/a').authority).toBe('localhost');
  });
});

describe('toUriPath', () => {
  it('converts Windows paths and keeps POSIX paths', () => {
    expect(toUriPath('C:\\app\\a.txt')).toBe('/C:/app/a.txt');
    expect(toUriPath('/etc/we\\ird')).toBe('/etc/we\\ird');
  });
});

describe('isAncestor', () => {
  it('matches parent directories only', () => {
    expect(isAncestor('/', '/etc/a')).toBe(true);
    expect(isAncestor('/etc', '/etc/a')).toBe(true);
    expect(isAncestor('/et', '/etc/a')).toBe(false);
    expect(isAncestor('/etc/a', '/etc/a')).toBe(false);
  });
});
