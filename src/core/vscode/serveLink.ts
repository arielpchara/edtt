import { isValidPort } from '../tunnel';
import { isLinkableTarget } from './link';
import { ServeLinkRequest, SshEnv, SshLogin, VscodeLink } from './types';

/**
 * Derives how the current user reached this machine. sshd sets SSH_CONNECTION to
 * "<client ip> <client port> <server ip> <server port>".
 */
export const detectSshLogin = (env: SshEnv): SshLogin | undefined => {
  const [, , host, rawPort] = (env.SSH_CONNECTION ?? '').split(' ');
  // Under sudo, USER is root but the SSH login was SUDO_USER.
  const user = env.SUDO_USER ?? env.USER ?? env.LOGNAME;
  const sshPort = Number(rawPort);
  if (!host || !user || !isValidPort(sshPort)) {
    return undefined;
  }
  const target = `${user}@${host}`;
  return isLinkableTarget(target) ? { target, sshPort } : undefined;
};

export const resolveServeLink = (request: ServeLinkRequest): VscodeLink => {
  const { port, useTls } = request;
  const login: SshLogin | undefined =
    request.sshTarget === undefined
      ? detectSshLogin(request.env)
      : { target: request.sshTarget, sshPort: undefined };
  if (login === undefined) {
    return { kind: 'local', port, useTls };
  }
  return {
    kind: 'ssh',
    target: login.target,
    sshPort: request.sshPort ?? login.sshPort,
    remotePort: port,
    useTls,
  };
};
