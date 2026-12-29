import type * as vscode from 'vscode';
import { createFileSystemProvider } from '../fileSystemProvider';
import { Sessions } from '../sessions';
import { ReditorClient } from '../types';

jest.mock(
  'vscode',
  () => {
    const error =
      (code: string) =>
      (detail: unknown): Error =>
        new Error(`${code}: ${String(detail)}`);
    return {
      FileType: { File: 1, Directory: 2 },
      EventEmitter: class {
        event = (): undefined => undefined;
      },
      FileSystemError: {
        FileNotFound: error('FileNotFound'),
        NoPermissions: error('NoPermissions'),
        Unavailable: error('Unavailable'),
      },
    };
  },
  { virtual: true },
);

const uri = (path: string, query = 'target=demo@box&port=3000'): vscode.Uri =>
  ({ path, query, toString: () => path }) as unknown as vscode.Uri;

const setup = (served = { path: '/etc/app.conf', size: 3, mtimeMs: 42 }) => {
  const write = jest.fn(async () => ({ ok: true as const, value: undefined }));
  const client: ReditorClient = {
    securityEnabled: async () => ({ ok: true, value: false }),
    exchangeOtp: async () => ({ ok: true, value: '' }),
    meta: async () => ({ ok: true, value: served }),
    read: async () => ({ ok: true, value: Buffer.from('abc') }),
    write,
  };
  const sessions: Sessions = {
    run: (_link, operation) => operation(client),
    dispose: () => undefined,
  };
  return { provider: createFileSystemProvider(sessions), write };
};

const overwrite = { create: true, overwrite: true };

describe('createFileSystemProvider', () => {
  it('stats the served file with the server mtime, so VS Code can detect conflicts', async () => {
    const { provider } = setup();
    expect(await provider.stat(uri('/etc/app.conf'))).toMatchObject({
      type: 1,
      mtime: 42,
      size: 3,
    });
  });

  it('stats parents as directories and siblings as missing', async () => {
    const { provider } = setup();
    expect(await provider.stat(uri('/etc'))).toMatchObject({ type: 2 });
    await expect(provider.stat(uri('/etc/other'))).rejects.toThrow('FileNotFound');
  });

  it('stats a file deleted on the server as missing', async () => {
    const { provider } = setup({ path: '/etc/app.conf', size: 0, mtimeMs: 0 });
    await expect(provider.stat(uri('/etc/app.conf'))).rejects.toThrow('FileNotFound');
  });

  it('reads and writes the served file', async () => {
    const { provider, write } = setup();
    expect(await provider.readFile(uri('/etc/app.conf'))).toEqual(Buffer.from('abc'));
    await provider.writeFile(uri('/etc/app.conf'), Buffer.from('olá'), overwrite);
    expect(write).toHaveBeenCalledWith('olá', undefined);
  });

  it('keeps a byte order mark', async () => {
    const { provider, write } = setup();
    await provider.writeFile(uri('/etc/app.conf'), Buffer.from('\uFEFFa'), overwrite);
    expect(write).toHaveBeenCalledWith('\uFEFFa', undefined);
  });

  it('refuses to save over a different file served on the same port', async () => {
    const { provider, write } = setup({ path: '/etc/other.conf', size: 1, mtimeMs: 1 });
    await expect(
      provider.writeFile(uri('/etc/app.conf'), Buffer.from('a'), overwrite),
    ).rejects.toThrow('now serving /etc/other.conf');
    expect(write).not.toHaveBeenCalled();
  });

  it('refuses content that is not UTF-8', async () => {
    const { provider, write } = setup();
    await expect(
      provider.writeFile(uri('/etc/app.conf'), Buffer.from([0xff, 0xfe]), overwrite),
    ).rejects.toThrow('UTF-8');
    expect(write).not.toHaveBeenCalled();
  });

  it('rejects a URI without a valid link', async () => {
    const { provider } = setup();
    await expect(provider.stat(uri('/etc/app.conf', ''))).rejects.toThrow('no valid port');
  });
});
