import { spawn } from 'child_process';
import { findFreePort, isPortOpen, waitForPort } from '../ports';
import { openTunnel, SpawnSsh } from '../tunnel';

const request = async () => ({
  target: 'demo@box',
  localPort: await findFreePort(),
  remotePort: 3000,
  remoteHost: 'localhost',
});

const runNode =
  (script: string): SpawnSsh =>
  () =>
    spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'ignore', 'pipe'] });

describe('openTunnel', () => {
  it('resolves once the local port accepts connections, and closes', async () => {
    const req = await request();
    const spawnFn = jest.fn(
      runNode(`require('net').createServer().listen(${req.localPort}, '127.0.0.1')`),
    );
    const result = await openTunnel(req, { spawnFn });
    if (!result.ok) throw new Error(result.error);
    const [command, args] = spawnFn.mock.calls[0] as unknown as [string, string[]];
    expect(command).toBe('ssh');
    expect(args).toEqual(expect.arrayContaining(['BatchMode=yes', 'demo@box']));

    const exited = new Promise<void>((resolve) => result.tunnel.onExit(resolve));
    result.tunnel.close();
    await exited;
    expect(await isPortOpen(req.localPort)).toBe(false);
  });

  it('returns the last stderr line when ssh exits', async () => {
    const spawnFn = runNode(`console.error('warning\\nPermission denied'); process.exit(255)`);
    expect(await openTunnel(await request(), { spawnFn })).toEqual({
      ok: false,
      error: 'Permission denied',
    });
  });

  it('fails when ssh is not installed', async () => {
    const spawnFn: SpawnSsh = () => spawn('reditor-no-such-command');
    const result = await openTunnel(await request(), { spawnFn });
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('ENOENT') });
  });

  it('gives up after the timeout', async () => {
    const spawnFn = runNode('setInterval(() => {}, 1000)');
    const result = await openTunnel(await request(), { spawnFn, timeoutMs: 300 });
    expect(result).toEqual({ ok: false, error: 'Could not connect to demo@box' });
  });
});

describe('waitForPort', () => {
  it('stops early when told to', async () => {
    expect(await waitForPort(await findFreePort(), 60_000, () => true)).toBe(false);
  });
});
