import * as vscode from 'vscode';
import { createClient } from './client';
import { SCHEME } from './documentUri';
import { createFileSystemProvider } from './fileSystemProvider';
import { askForLink, openLink } from './openLink';
import { askOtp, makeConfirmTarget, openTunnelWithFallback } from './prompts';
import { createSessions } from './sessions';

export const activate = (context: vscode.ExtensionContext): void => {
  const sessions = createSessions({
    createClient,
    confirmTarget: makeConfirmTarget(context.globalState),
    openTunnel: openTunnelWithFallback,
    askOtp,
  });

  context.subscriptions.push(
    sessions,
    vscode.workspace.registerFileSystemProvider(SCHEME, createFileSystemProvider(sessions), {
      isCaseSensitive: true,
    }),
    vscode.window.registerUriHandler({
      handleUri: async (uri) => {
        if (uri.path === '/open') {
          await openLink(sessions, uri.query);
        }
      },
    }),
    vscode.commands.registerCommand('reditor.openLink', () => askForLink(sessions)),
  );
};
