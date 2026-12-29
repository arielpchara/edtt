import fs from 'fs';
import http from 'http';
import { AddressInfo } from 'net';
import os from 'os';
import path from 'path';
import { createApp } from '../../../src/adapters/http';
import { buildRuntime, buildTestConfig } from '../../../src/__tests__/adapters/http/testRuntime';
import { AppConfig } from '../../../src/config/types';
import { createClient } from '../client';
import { ReditorClient } from '../types';

let tmpDir: string;
let file: string;
let server: http.Server | undefined;

const listen = async (handler: http.RequestListener): Promise<ReditorClient> => {
  const created = http.createServer(handler);
  server = created;
  await new Promise<void>((resolve) => created.listen(0, 'localhost', resolve));
  return createClient((created.address() as AddressInfo).port, false);
};

const serve = (overrides: Partial<AppConfig> = {}): Promise<ReditorClient> =>
  listen(createApp(buildRuntime(buildTestConfig({ file, ...overrides }))));

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reditor-vscode-'));
  file = path.join(tmpDir, 'app.yaml');
  fs.writeFileSync(file, 'olá: 1\n');
});

afterEach(async () => {
  await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
  server = undefined;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('createClient', () => {
  it('reads the metadata and raw bytes of the served file', async () => {
    const client = await serve();
    const stat = fs.statSync(file);
    expect(await client.meta()).toEqual({
      ok: true,
      value: { path: file, size: stat.size, mtimeMs: Math.trunc(stat.mtimeMs) },
    });
    const read = await client.read();
    expect(read.ok && Buffer.from(read.value).toString('utf8')).toBe('olá: 1\n');
  });

  it('writes non-ASCII content to the file', async () => {
    const client = await serve();
    expect((await client.write('olá: 2 ✓\n')).ok).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toBe('olá: 2 ✓\n');
  });

  it('requires a token when security is on, and accepts an exchanged one', async () => {
    const client = await serve({ securityEnabled: true, otp: '123456' });
    expect(await client.securityEnabled()).toEqual({ ok: true, value: true });
    expect(await client.read()).toMatchObject({ ok: false, error: { kind: 'UNAUTHORIZED' } });
    const token = await client.exchangeOtp('123456');
    expect(token.ok && (await client.read(token.value)).ok).toBe(true);
  });

  it('reports a wrong OTP as unauthorized', async () => {
    const client = await serve({ securityEnabled: true, otp: '123456' });
    expect(await client.exchangeOtp('000000')).toEqual({
      ok: false,
      error: { kind: 'UNAUTHORIZED', message: 'Invalid OTP' },
    });
  });

  it('reports a deleted file as not found', async () => {
    const client = await serve();
    fs.rmSync(file);
    expect(await client.read()).toMatchObject({ ok: false, error: { kind: 'NOT_FOUND' } });
  });

  it('passes on the message when a save is too large', async () => {
    const client = await serve();
    expect(await client.write('x'.repeat(600_000))).toMatchObject({
      ok: false,
      error: { kind: 'REJECTED', message: expect.stringContaining('too large') },
    });
  });

  it('asks for an update when the server sends no path or mtime', async () => {
    const client = await listen((_req, res) => res.end('{"filename":"a","size":1}'));
    expect(await client.meta()).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('older Reditor') },
    });
  });

  it('reports an unreachable server', async () => {
    const client = await serve();
    await new Promise((resolve) => server?.close(resolve));
    server = undefined;
    expect(await client.meta()).toMatchObject({ ok: false, error: { kind: 'UNREACHABLE' } });
  });
});
