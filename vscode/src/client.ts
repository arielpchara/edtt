import http from 'http';
import https from 'https';
import { ClientError, FileMeta, ReditorClient, Result } from './types';

const REQUEST_TIMEOUT_MS = 10_000;

type Reply = { status: number; body: Buffer };

type RequestOptions = { method?: string; token?: string; json?: unknown };

const fail = (kind: ClientError['kind'], message: string): { ok: false; error: ClientError } => ({
  ok: false,
  error: { kind, message },
});

const parseJson = (body: Buffer): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(body.toString('utf8'));
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

const send = (
  port: number,
  useTls: boolean,
  path: string,
  { method = 'GET', token, json }: RequestOptions,
): Promise<Result<Reply>> =>
  new Promise((resolve) => {
    const payload = json === undefined ? undefined : Buffer.from(JSON.stringify(json), 'utf8');
    const options: https.RequestOptions = {
      host: 'localhost',
      port,
      path,
      method,
      // serve uses a self-signed certificate; SSH already authenticates and encrypts this hop.
      rejectUnauthorized: false,
      headers: {
        ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
        ...(payload === undefined
          ? {}
          : { 'Content-Type': 'application/json', 'Content-Length': payload.length }),
      },
    };
    const unreachable = (err: Error): void =>
      resolve(fail('UNREACHABLE', `Reditor is not answering (${err.message}). Is serve running?`));

    const req = (useTls ? https : http).request(options, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('error', unreachable);
      res.on('end', () =>
        resolve({ ok: true, value: { status: res.statusCode ?? 0, body: Buffer.concat(chunks) } }),
      );
    });
    req.setTimeout(REQUEST_TIMEOUT_MS, () => req.destroy(new Error('timed out')));
    req.on('error', unreachable);
    req.end(payload);
  });

const errorFromReply = ({ status, body }: Reply): { ok: false; error: ClientError } => {
  const { error } = parseJson(body);
  const message = typeof error === 'string' ? error : `Reditor answered with HTTP ${status}`;
  if (status === 401) {
    return fail('UNAUTHORIZED', message);
  }
  return fail(status === 404 ? 'NOT_FOUND' : 'REJECTED', message);
};

const parseMeta = (body: Buffer): Result<FileMeta> => {
  const { path, size, mtimeMs } = parseJson(body);
  if (typeof path !== 'string' || typeof size !== 'number' || typeof mtimeMs !== 'number') {
    return fail('REJECTED', 'The server runs an older Reditor. Update it and start serve again.');
  }
  return { ok: true, value: { path, size, mtimeMs } };
};

export const createClient = (port: number, useTls: boolean): ReditorClient => {
  const request = async <T>(
    path: string,
    options: RequestOptions,
    parse: (body: Buffer) => Result<T>,
  ): Promise<Result<T>> => {
    const reply = await send(port, useTls, path, options);
    if (!reply.ok) {
      return reply;
    }
    const { status, body } = reply.value;
    return status >= 200 && status < 300 ? parse(body) : errorFromReply(reply.value);
  };

  return {
    securityEnabled: () =>
      request('/health', {}, (body) => {
        const { securityEnabled } = parseJson(body);
        return typeof securityEnabled === 'boolean'
          ? { ok: true, value: securityEnabled }
          : fail('REJECTED', `Port ${port} is not a Reditor server`);
      }),
    exchangeOtp: (otp) =>
      request('/auth/exchange-token', { method: 'POST', json: { otp } }, (body) => {
        const { token } = parseJson(body);
        return typeof token === 'string'
          ? { ok: true, value: token }
          : fail('REJECTED', 'Reditor did not return a token');
      }),
    meta: (token) => request('/file-meta', { token }, parseMeta),
    read: (token) => request('/file', { token }, (body) => ({ ok: true, value: body })),
    write: (content, token) =>
      request('/file', { method: 'PUT', token, json: { content } }, () => ({
        ok: true,
        value: undefined,
      })),
  };
};
