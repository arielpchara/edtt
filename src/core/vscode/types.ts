/** Where the extension finds a running `reditor serve`. */
export type VscodeLink =
  | {
      kind: 'ssh';
      target: string;
      sshPort: number | undefined;
      remotePort: number;
      useTls: boolean;
    }
  | { kind: 'local'; port: number; useTls: boolean };

export type VscodeLinkResult = { ok: true; link: VscodeLink } | { ok: false; error: string };

export type SshEnv = Readonly<Record<string, string | undefined>>;

export type SshLogin = { target: string; sshPort: number | undefined };

export type ServeLinkRequest = {
  sshTarget: string | undefined;
  sshPort: number | undefined;
  port: number;
  useTls: boolean;
  env: SshEnv;
};
