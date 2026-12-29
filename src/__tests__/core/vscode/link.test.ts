import {
  buildLinkQuery,
  buildVscodeLink,
  isLinkableTarget,
  parseLinkQuery,
  VscodeLink,
} from '../../../core/vscode';

const ssh: VscodeLink = {
  kind: 'ssh',
  target: 'demo@10.0.0.5',
  sshPort: 2222,
  remotePort: 3000,
  useTls: false,
};

describe('buildVscodeLink', () => {
  it('includes the SSH target and ports', () => {
    expect(buildVscodeLink(ssh)).toBe(
      'vscode://arielpchara.reditor/open?target=demo@10.0.0.5&sshPort=2222&port=3000',
    );
  });

  it('omits the default SSH port', () => {
    expect(buildVscodeLink({ ...ssh, sshPort: 22 })).not.toContain('sshPort');
  });

  it('builds a link to a local port', () => {
    expect(buildVscodeLink({ kind: 'local', port: 8080, useTls: true })).toBe(
      'vscode://arielpchara.reditor/open?port=8080&https=1',
    );
  });
});

describe('parseLinkQuery', () => {
  it.each<VscodeLink>([
    ssh,
    { ...ssh, sshPort: undefined, useTls: true },
    { ...ssh, target: 'demo@fe80::1' },
    { kind: 'local', port: 8080, useTls: false },
  ])('round-trips %j', (link) => {
    expect(parseLinkQuery(buildLinkQuery(link))).toEqual({ ok: true, link });
  });

  it.each([
    ['a missing port', 'target=demo@box'],
    ['a port out of range', 'target=demo@box&port=70000'],
    ['an ssh option as target', 'target=-oProxyCommand=evil&port=3000'],
    ['an empty target', 'target=&port=3000'],
    ['an invalid SSH port', 'target=demo@box&port=3000&sshPort=x'],
  ])('rejects %s', (_name, query) => {
    expect(parseLinkQuery(query).ok).toBe(false);
  });
});

describe('isLinkableTarget', () => {
  it('accepts an SSH config alias', () => {
    expect(isLinkableTarget('prod-web_1')).toBe(true);
  });

  it.each(['-L', 'a b', 'a&port=1', 'a%20b', 'a;b', ''])('rejects %j', (target) => {
    expect(isLinkableTarget(target)).toBe(false);
  });
});
