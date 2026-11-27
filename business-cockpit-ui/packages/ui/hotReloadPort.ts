/**
 * The port at which the browser reaches the hot reload socket of the dev server. In a dev container
 * the browser outside connects to the port of the dev server plus HOST_PORTOFFSET (the port forward).
 * An unset, empty, negative or non-numeric offset, or one which leaves the port range, means no offset.
 */
export function hotReloadPortOf(devServerPort: number, env: Record<string, string | undefined>): number {
  const offset = Number(env.HOST_PORTOFFSET ?? 0);
  const port = devServerPort + offset;
  return Number.isInteger(offset) && offset > 0 && port <= 65535 ? port : devServerPort;
}
