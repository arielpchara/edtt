export type ClientErrorKind = 'UNREACHABLE' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'REJECTED';

export type ClientError = { kind: ClientErrorKind; message: string };

export type Result<T> = { ok: true; value: T } | { ok: false; error: ClientError };

export type FileMeta = { path: string; size: number; mtimeMs: number };

export type ReditorClient = {
  securityEnabled: () => Promise<Result<boolean>>;
  exchangeOtp: (otp: string) => Promise<Result<string>>;
  meta: (token?: string) => Promise<Result<FileMeta>>;
  read: (token?: string) => Promise<Result<Uint8Array>>;
  write: (content: string, token?: string) => Promise<Result<undefined>>;
};

export type Tunnel = {
  localPort: number;
  close: () => void;
  onExit: (listener: () => void) => void;
};

export type TunnelResult = { ok: true; tunnel: Tunnel } | { ok: false; error: string };
