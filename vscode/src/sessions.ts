import { buildLinkQuery, VscodeLink } from '../../src/core/vscode';
import { ClientError, ReditorClient, Result, TunnelResult } from './types';

export type SshLink = Extract<VscodeLink, { kind: 'ssh' }>;

export type SessionDeps = {
  createClient: (port: number, useTls: boolean) => ReditorClient;
  /** Asks the user before the first connection to a target. */
  confirmTarget: (link: SshLink) => Promise<boolean>;
  openTunnel: (link: SshLink) => Promise<TunnelResult>;
  askOtp: () => Promise<string | undefined>;
};

export type Operation<T> = (client: ReditorClient, token?: string) => Promise<Result<T>>;

export type Sessions = {
  run: <T>(link: VscodeLink, operation: Operation<T>) => Promise<Result<T>>;
  dispose: () => void;
};

type Session = { client: ReditorClient; token: string | undefined; close: () => void };

const unreachable = (message: string): { ok: false; error: ClientError } => ({
  ok: false,
  error: { kind: 'UNREACHABLE', message },
});

/** Keeps one tunnel and one token per link, and reconnects on the next use after a drop. */
export const createSessions = (deps: SessionDeps): Sessions => {
  const sessions = new Map<string, Promise<Result<Session>>>();
  const logins = new Map<Session, Promise<Result<undefined>>>();

  const connect = async (link: VscodeLink, forget: () => void): Promise<Result<Session>> => {
    if (link.kind === 'local') {
      const client = deps.createClient(link.port, link.useTls);
      return { ok: true, value: { client, token: undefined, close: () => undefined } };
    }
    if (!(await deps.confirmTarget(link))) {
      return unreachable(`Connection to ${link.target} was cancelled`);
    }
    const opened = await deps.openTunnel(link);
    if (!opened.ok) {
      return unreachable(`SSH: ${opened.error}`);
    }
    const { tunnel } = opened;
    tunnel.onExit(forget);
    const client = deps.createClient(tunnel.localPort, link.useTls);
    return { ok: true, value: { client, token: undefined, close: tunnel.close } };
  };

  const getSession = (link: VscodeLink): Promise<Result<Session>> => {
    const key = buildLinkQuery(link);
    const existing = sessions.get(key);
    if (existing) {
      return existing;
    }
    const forget = (): void => {
      if (sessions.get(key) === pending) {
        sessions.delete(key);
      }
    };
    const pending: Promise<Result<Session>> = connect(link, forget)
      .catch((err: unknown) => unreachable(err instanceof Error ? err.message : String(err)))
      .then((result) => {
        if (!result.ok) {
          forget();
        }
        return result;
      });
    sessions.set(key, pending);
    return pending;
  };

  const login = async (session: Session): Promise<Result<undefined>> => {
    const security = await session.client.securityEnabled();
    if (!security.ok) {
      return security;
    }
    if (!security.value) {
      return { ok: false, error: { kind: 'REJECTED', message: 'Reditor refused the request' } };
    }
    const otp = await deps.askOtp();
    if (otp === undefined) {
      return { ok: false, error: { kind: 'UNAUTHORIZED', message: 'No one-time password given' } };
    }
    const exchanged = await session.client.exchangeOtp(otp.trim());
    if (!exchanged.ok) {
      return exchanged;
    }
    session.token = exchanged.value;
    return { ok: true, value: undefined };
  };

  // Concurrent requests share one prompt: each wrong OTP counts towards the server's lockout.
  const loginOnce = (session: Session): Promise<Result<undefined>> => {
    const existing = logins.get(session);
    if (existing) {
      return existing;
    }
    const pending = login(session).finally(() => logins.delete(session));
    logins.set(session, pending);
    return pending;
  };

  return {
    run: async (link, operation) => {
      const session = await getSession(link);
      if (!session.ok) {
        return session;
      }
      const { value } = session;
      const usedToken = value.token;
      const first = await operation(value.client, usedToken);
      if (first.ok || first.error.kind !== 'UNAUTHORIZED') {
        return first;
      }
      if (value.token === usedToken) {
        const loggedIn = await loginOnce(value);
        if (!loggedIn.ok) {
          return loggedIn;
        }
      }
      return operation(value.client, value.token);
    },
    dispose: () => {
      for (const pending of sessions.values()) {
        void pending.then((session) => session.ok && session.value.close());
      }
      sessions.clear();
    },
  };
};
