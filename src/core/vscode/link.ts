import { isValidPort } from '../tunnel';
import { VscodeLink, VscodeLinkResult } from './types';

export const VSCODE_EXTENSION_ID = 'arielpchara.reditor';

const DEFAULT_SSH_PORT = 22;

// Links can come from any web page and end up as an ssh argument. Only characters that need no
// URL encoding are allowed, and a leading dash is rejected so a target cannot be an ssh option.
const LINK_TARGET = /^[A-Za-z0-9_.:][A-Za-z0-9_.:@-]*$/;

export const isLinkableTarget = (target: string): boolean => LINK_TARGET.test(target);

export const buildLinkQuery = (link: VscodeLink): string => {
  const tls = link.useTls ? '&https=1' : '';
  if (link.kind === 'local') {
    return `port=${link.port}${tls}`;
  }
  const sshPort =
    link.sshPort === undefined || link.sshPort === DEFAULT_SSH_PORT
      ? ''
      : `&sshPort=${link.sshPort}`;
  return `target=${link.target}${sshPort}&port=${link.remotePort}${tls}`;
};

export const buildVscodeLink = (link: VscodeLink): string =>
  `vscode://${VSCODE_EXTENSION_ID}/open?${buildLinkQuery(link)}`;

export const parseLinkQuery = (query: string): VscodeLinkResult => {
  const params = new URLSearchParams(query);
  const port = Number(params.get('port') ?? '');
  if (!isValidPort(port)) {
    return { ok: false, error: 'The link has no valid port' };
  }
  const useTls = params.get('https') === '1';

  const target = params.get('target');
  if (target === null) {
    return { ok: true, link: { kind: 'local', port, useTls } };
  }
  if (!isLinkableTarget(target)) {
    return { ok: false, error: 'The link has an invalid SSH target' };
  }

  const rawSshPort = params.get('sshPort');
  const sshPort = rawSshPort === null ? undefined : Number(rawSshPort);
  if (sshPort !== undefined && !isValidPort(sshPort)) {
    return { ok: false, error: 'The link has an invalid SSH port' };
  }
  return { ok: true, link: { kind: 'ssh', target, sshPort, remotePort: port, useTls } };
};
