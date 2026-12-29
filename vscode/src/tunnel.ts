import { ChildProcess, spawn } from 'child_process';
import { buildSshArgs, TunnelRequest } from '../../src/core/tunnel';
import { waitForPort } from './ports';
import { TunnelResult } from './types';

const CONNECT_TIMEOUT_MS = 20_000;

export type SpawnSsh = (command: string, args: readonly string[]) => ChildProcess;

export type TunnelDeps = { spawnFn?: SpawnSsh; timeoutMs?: number };

const defaultSpawn: SpawnSsh = (command, args) =>
  spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });

/** Opens `ssh -N -L` in the background. BatchMode makes ssh fail instead of asking for input. */
export const openTunnel = async (
  request: TunnelRequest,
  { spawnFn = defaultSpawn, timeoutMs = CONNECT_TIMEOUT_MS }: TunnelDeps = {},
): Promise<TunnelResult> => {
  let exited = false;
  let stderr = '';

  const child = spawnFn('ssh', ['-o', 'BatchMode=yes', ...buildSshArgs(request)]);
  const exit = new Promise<void>((resolve) => {
    const finish = (): void => {
      exited = true;
      resolve();
    };
    child.once('error', (err) => {
      stderr += err.message;
      finish();
    });
    child.once('close', finish);
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString('utf8')).slice(-2_000);
  });

  const open = await waitForPort(request.localPort, timeoutMs, () => exited);
  if (!open || exited) {
    child.kill();
    const reason = stderr.trim().split('\n').at(-1)?.trim();
    return { ok: false, error: reason || `Could not connect to ${request.target}` };
  }
  return {
    ok: true,
    tunnel: {
      localPort: request.localPort,
      close: () => void child.kill(),
      onExit: (listener) => void exit.then(listener),
    },
  };
};
