import { buildLinkQuery, VscodeLink } from '../../src/core/vscode';

export const SCHEME = 'reditor';

export type UriParts = { scheme: string; authority: string; path: string; query: string };

/** Server paths may be Windows paths; URI paths always use forward slashes. */
export const toUriPath = (serverPath: string): string =>
  /^[A-Za-z]:[\\/]/.test(serverPath) ? `/${serverPath.replace(/\\/g, '/')}` : serverPath;

const displayHost = (link: VscodeLink): string => {
  if (link.kind === 'local') {
    return 'localhost';
  }
  const host = link.target.slice(link.target.lastIndexOf('@') + 1);
  return host.includes(':') ? `[${host}]` : host;
};

/** The query carries the whole link, so VS Code can restore the tab after a restart. */
export const buildDocumentUri = (link: VscodeLink, serverPath: string): UriParts => ({
  scheme: SCHEME,
  authority: displayHost(link),
  path: toUriPath(serverPath),
  query: buildLinkQuery(link),
});

export const isAncestor = (directory: string, filePath: string): boolean =>
  filePath.startsWith(directory.endsWith('/') ? directory : `${directory}/`);
