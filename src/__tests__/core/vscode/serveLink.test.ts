import { detectSshLogin, resolveServeLink } from '../../../core/vscode';

const SSH_CONNECTION = '192.168.1.9 51000 10.0.0.5 2222';

describe('detectSshLogin', () => {
  it('reads the server address and user from the environment', () => {
    expect(detectSshLogin({ SSH_CONNECTION, USER: 'demo' })).toEqual({
      target: 'demo@10.0.0.5',
      sshPort: 2222,
    });
  });

  it('prefers the user who ran sudo', () => {
    const login = detectSshLogin({ SSH_CONNECTION, USER: 'root', SUDO_USER: 'demo' });
    expect(login?.target).toBe('demo@10.0.0.5');
  });

  it('returns undefined outside an SSH session', () => {
    expect(detectSshLogin({ USER: 'demo' })).toBeUndefined();
  });

  it('returns undefined when SSH_CONNECTION is malformed', () => {
    expect(detectSshLogin({ SSH_CONNECTION: 'nope', USER: 'demo' })).toBeUndefined();
  });

  it('returns undefined when the user is unknown', () => {
    expect(detectSshLogin({ SSH_CONNECTION })).toBeUndefined();
  });
});

describe('resolveServeLink', () => {
  const base = { sshTarget: undefined, sshPort: undefined, port: 3000, useTls: false };
  const env = { SSH_CONNECTION, USER: 'demo' };

  it('uses the detected login', () => {
    expect(resolveServeLink({ ...base, env })).toEqual({
      kind: 'ssh',
      target: 'demo@10.0.0.5',
      sshPort: 2222,
      remotePort: 3000,
      useTls: false,
    });
  });

  it('lets an explicit target replace the detected host and port', () => {
    expect(resolveServeLink({ ...base, sshTarget: 'prod', env })).toMatchObject({
      target: 'prod',
      sshPort: undefined,
    });
  });

  it('lets an explicit SSH port replace the detected one', () => {
    expect(resolveServeLink({ ...base, sshPort: 2200, env })).toMatchObject({ sshPort: 2200 });
  });

  it('falls back to a local link outside SSH', () => {
    expect(resolveServeLink({ ...base, env: {} })).toEqual({
      kind: 'local',
      port: 3000,
      useTls: false,
    });
  });
});
