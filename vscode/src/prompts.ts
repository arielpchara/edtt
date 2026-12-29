import * as vscode from 'vscode';
import { buildSshArgs, DEFAULT_TUNNEL_REMOTE_HOST, TunnelRequest } from '../../src/core/tunnel';
import { findFreePort, waitForPort } from './ports';
import { SshLink } from './sessions';
import { openTunnel } from './tunnel';
import { TunnelResult } from './types';

const TRUSTED_TARGETS_KEY = 'trustedTargets';
const TERMINAL_LOGIN_TIMEOUT_MS = 120_000;

export const makeConfirmTarget =
  (state: vscode.Memento) =>
  async (link: SshLink): Promise<boolean> => {
    const id = link.sshPort === undefined ? link.target : `${link.target} (port ${link.sshPort})`;
    const trusted = state.get<string[]>(TRUSTED_TARGETS_KEY, []);
    if (trusted.includes(id)) {
      return true;
    }
    const answer = await vscode.window.showWarningMessage(
      `Connect to ${id} over SSH?`,
      {
        modal: true,
        detail:
          'Reditor will use your SSH keys and remember this server. Only continue if you know it.',
      },
      'Connect',
    );
    if (answer !== 'Connect') {
      return false;
    }
    await state.update(TRUSTED_TARGETS_KEY, [...trusted, id]);
    return true;
  };

export const askOtp = async (): Promise<string | undefined> =>
  vscode.window.showInputBox({
    title: 'Reditor',
    prompt: 'One-time password printed by reditor serve',
    password: true,
    ignoreFocusOut: true,
  });

/** Runs ssh in a terminal, where it can ask for a password or key passphrase. */
const openTerminalTunnel = async (request: TunnelRequest): Promise<TunnelResult> => {
  const terminal = vscode.window.createTerminal({
    name: `Reditor: ${request.target}`,
    shellPath: 'ssh',
    shellArgs: buildSshArgs(request),
    isTransient: true,
  });
  let closed = false;
  const exit = new Promise<void>((resolve) => {
    const subscription = vscode.window.onDidCloseTerminal((candidate) => {
      if (candidate === terminal) {
        closed = true;
        subscription.dispose();
        resolve();
      }
    });
  });
  terminal.show();

  if (!(await waitForPort(request.localPort, TERMINAL_LOGIN_TIMEOUT_MS, () => closed))) {
    return { ok: false, error: `Could not connect to ${request.target}` };
  }
  return {
    ok: true,
    tunnel: {
      localPort: request.localPort,
      close: () => terminal.dispose(),
      onExit: (listener) => void exit.then(listener),
    },
  };
};

export const openTunnelWithFallback = async (link: SshLink): Promise<TunnelResult> => {
  const buildRequest = async (): Promise<TunnelRequest> => ({
    target: link.target,
    sshPort: link.sshPort,
    remotePort: link.remotePort,
    remoteHost: DEFAULT_TUNNEL_REMOTE_HOST,
    localPort: await findFreePort(),
  });

  const result = await openTunnel(await buildRequest());
  if (result.ok) {
    return result;
  }
  const answer = await vscode.window.showErrorMessage(
    `Could not connect to ${link.target}: ${result.error}`,
    'Log In From Terminal',
  );
  return answer === undefined ? result : openTerminalTunnel(await buildRequest());
};
