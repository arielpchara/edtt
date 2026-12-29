import { VscodeLink } from '../../../src/core/vscode';
import { createSessions, SessionDeps } from '../sessions';
import { ReditorClient, Tunnel } from '../types';

const link: VscodeLink = {
  kind: 'ssh',
  target: 'demo@box',
  sshPort: undefined,
  remotePort: 3000,
  useTls: false,
};

const meta = { path: '/a', size: 1, mtimeMs: 1 };

const buildClient = (validToken?: string): ReditorClient => ({
  securityEnabled: async () => ({ ok: true, value: validToken !== undefined }),
  exchangeOtp: jest.fn(async () => ({ ok: true as const, value: validToken ?? '' })),
  meta: async (token) =>
    token === validToken
      ? { ok: true, value: meta }
      : { ok: false, error: { kind: 'UNAUTHORIZED', message: 'no' } },
  read: async () => ({ ok: true, value: new Uint8Array() }),
  write: async () => ({ ok: true, value: undefined }),
});

const setup = (overrides: Partial<SessionDeps> = {}, client = buildClient()) => {
  const exits: Array<() => void> = [];
  const close = jest.fn();
  const tunnel: Tunnel = { localPort: 5000, close, onExit: (listener) => exits.push(listener) };
  const deps = {
    createClient: jest.fn(() => client),
    confirmTarget: jest.fn(async () => true),
    openTunnel: jest.fn(async () => ({ ok: true as const, tunnel })),
    askOtp: jest.fn(async (): Promise<string | undefined> => '123456'),
    ...overrides,
  };
  return { deps, close, exits, client, sessions: createSessions(deps) };
};

const readMeta = (client: ReditorClient, token?: string) => client.meta(token);

describe('createSessions', () => {
  it('shares one tunnel between concurrent and later operations', async () => {
    const { sessions, deps } = setup();
    await Promise.all([sessions.run(link, readMeta), sessions.run(link, readMeta)]);
    expect(await sessions.run(link, readMeta)).toEqual({ ok: true, value: meta });
    expect(deps.openTunnel).toHaveBeenCalledTimes(1);
    expect(deps.createClient).toHaveBeenCalledWith(5000, false);
  });

  it('opens a new tunnel after the old one exits', async () => {
    const { sessions, deps, exits } = setup();
    await sessions.run(link, readMeta);
    exits.forEach((exit) => exit());
    await sessions.run(link, readMeta);
    expect(deps.openTunnel).toHaveBeenCalledTimes(2);
  });

  it('never starts ssh when the user declines the target', async () => {
    const { sessions, deps } = setup({ confirmTarget: async () => false });
    expect((await sessions.run(link, readMeta)).ok).toBe(false);
    expect(deps.openTunnel).not.toHaveBeenCalled();
  });

  it('retries after a failed tunnel instead of caching the failure', async () => {
    const openTunnel = jest.fn(async () => ({ ok: false as const, error: 'refused' }));
    const { sessions } = setup({ openTunnel });
    expect(await sessions.run(link, readMeta)).toMatchObject({
      ok: false,
      error: { message: 'SSH: refused' },
    });
    await sessions.run(link, readMeta);
    expect(openTunnel).toHaveBeenCalledTimes(2);
  });

  it('uses the port directly for a local link', async () => {
    const { sessions, deps } = setup();
    await sessions.run({ kind: 'local', port: 8080, useTls: false }, readMeta);
    expect(deps.openTunnel).not.toHaveBeenCalled();
    expect(deps.createClient).toHaveBeenCalledWith(8080, false);
  });

  it('asks for the OTP once for concurrent operations', async () => {
    const { sessions, deps, client } = setup({}, buildClient('jwt'));
    const results = await Promise.all([sessions.run(link, readMeta), sessions.run(link, readMeta)]);
    expect(results.every((result) => result.ok)).toBe(true);
    expect(deps.askOtp).toHaveBeenCalledTimes(1);
    expect(client.exchangeOtp).toHaveBeenCalledTimes(1);
  });

  it('reports unauthorized when the OTP prompt is dismissed', async () => {
    const { sessions } = setup({ askOtp: async () => undefined }, buildClient('jwt'));
    expect(await sessions.run(link, readMeta)).toMatchObject({
      ok: false,
      error: { kind: 'UNAUTHORIZED' },
    });
  });

  it('closes tunnels on dispose', async () => {
    const { sessions, close } = setup();
    await sessions.run(link, readMeta);
    sessions.dispose();
    await Promise.resolve();
    expect(close).toHaveBeenCalled();
  });
});
