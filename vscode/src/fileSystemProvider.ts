import * as vscode from 'vscode';
import { parseLinkQuery, VscodeLink } from '../../src/core/vscode';
import { isAncestor, toUriPath } from './documentUri';
import { Sessions } from './sessions';
import { ClientError, FileMeta, Result } from './types';

const toFileSystemError = (error: ClientError, uri: vscode.Uri): vscode.FileSystemError => {
  switch (error.kind) {
    case 'NOT_FOUND':
      return vscode.FileSystemError.FileNotFound(uri);
    case 'UNAUTHORIZED':
      return vscode.FileSystemError.NoPermissions(error.message);
    case 'UNREACHABLE':
    case 'REJECTED':
      return vscode.FileSystemError.Unavailable(error.message);
  }
};

const readOnlyTree = (): never => {
  throw vscode.FileSystemError.NoPermissions('Reditor serves a single file');
};

export const createFileSystemProvider = (sessions: Sessions): vscode.FileSystemProvider => {
  const changes = new vscode.EventEmitter<vscode.FileChangeEvent[]>();

  const linkOf = (uri: vscode.Uri): VscodeLink => {
    const parsed = parseLinkQuery(uri.query);
    if (!parsed.ok) {
      throw vscode.FileSystemError.Unavailable(parsed.error);
    }
    return parsed.link;
  };

  const unwrap = <T>(result: Result<T>, uri: vscode.Uri): T => {
    if (!result.ok) {
      throw toFileSystemError(result.error, uri);
    }
    return result.value;
  };

  const fetchMeta = async (uri: vscode.Uri): Promise<FileMeta> =>
    unwrap(await sessions.run(linkOf(uri), (client, token) => client.meta(token)), uri);

  // serve may have been restarted with another file on the same port. Without this check, saving
  // an open tab would overwrite that other file.
  const assertServed = async (uri: vscode.Uri): Promise<void> => {
    const meta = await fetchMeta(uri);
    if (toUriPath(meta.path) !== uri.path) {
      throw vscode.FileSystemError.Unavailable(
        `Reditor is now serving ${meta.path}, not ${uri.path}`,
      );
    }
  };

  return {
    onDidChangeFile: changes.event,
    watch: () => new vscode.Disposable(() => undefined),
    stat: async (uri) => {
      const meta = await fetchMeta(uri);
      const served = toUriPath(meta.path);
      if (isAncestor(uri.path, served)) {
        return { type: vscode.FileType.Directory, ctime: 0, mtime: 0, size: 0 };
      }
      if (served !== uri.path || meta.mtimeMs === 0) {
        throw vscode.FileSystemError.FileNotFound(uri);
      }
      return { type: vscode.FileType.File, ctime: 0, mtime: meta.mtimeMs, size: meta.size };
    },
    readFile: async (uri) => {
      await assertServed(uri);
      return unwrap(await sessions.run(linkOf(uri), (client, token) => client.read(token)), uri);
    },
    writeFile: async (uri, content) => {
      let text: string;
      try {
        text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(content);
      } catch {
        throw vscode.FileSystemError.Unavailable('Reditor can only save UTF-8 text');
      }
      await assertServed(uri);
      unwrap(await sessions.run(linkOf(uri), (client, token) => client.write(text, token)), uri);
    },
    readDirectory: () => [],
    createDirectory: readOnlyTree,
    delete: readOnlyTree,
    rename: readOnlyTree,
  };
};
