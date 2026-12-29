import net from 'net';

const POLL_MS = 150;

export const findFreePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });

export const isPortOpen = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const finish = (open: boolean): void => {
      socket.destroy();
      resolve(open);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });

/** Polls until the port accepts connections, `isStopped` turns true, or the timeout passes. */
export const waitForPort = async (
  port: number,
  timeoutMs: number,
  isStopped: () => boolean,
): Promise<boolean> => {
  const deadline = Date.now() + timeoutMs;
  while (!isStopped() && Date.now() < deadline) {
    if (await isPortOpen(port)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return false;
};
