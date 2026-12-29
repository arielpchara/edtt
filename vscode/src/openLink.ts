import * as vscode from 'vscode';
import { parseLinkQuery } from '../../src/core/vscode';
import { buildDocumentUri } from './documentUri';
import { Sessions } from './sessions';

/** Opens the file behind a link query as an editor tab and returns its URI. */
export const openLink = async (
  sessions: Sessions,
  query: string,
): Promise<vscode.Uri | undefined> => {
  const parsed = parseLinkQuery(query);
  if (!parsed.ok) {
    void vscode.window.showErrorMessage(`Reditor: ${parsed.error}`);
    return undefined;
  }
  const { link } = parsed;
  const meta = await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: 'Reditor: opening file…' },
    () => sessions.run(link, (client, token) => client.meta(token)),
  );
  if (!meta.ok) {
    void vscode.window.showErrorMessage(`Reditor: ${meta.error.message}`);
    return undefined;
  }
  const uri = vscode.Uri.from(buildDocumentUri(link, meta.value.path));
  try {
    await vscode.window.showTextDocument(uri, { preview: false });
    return uri;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    void vscode.window.showErrorMessage(`Reditor: ${message}`);
    return undefined;
  }
};

/** Accepts a whole vscode:// link, for terminals that do not make it clickable. */
export const askForLink = async (sessions: Sessions): Promise<vscode.Uri | undefined> => {
  const input = await vscode.window.showInputBox({
    title: 'Reditor: Open Link',
    prompt: 'Paste the vscode:// link printed by reditor serve',
    ignoreFocusOut: true,
  });
  if (input === undefined) {
    return undefined;
  }
  return openLink(sessions, input.trim().split('?')[1] ?? '');
};
