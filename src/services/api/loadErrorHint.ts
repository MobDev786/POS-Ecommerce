/**
 * Status 0 is a request that got no answer at all (the phone is offline, or
 * the server could not be reached); 408 is one that timed out. Only these
 * are the connection's fault.
 */
const CONNECTION_STATUSES = new Set([0, 408]);

export function isConnectionError(error: unknown): boolean {
  const status = (error as { status?: unknown } | null | undefined)?.status;
  return typeof status === 'number' && CONNECTION_STATUSES.has(status);
}

/**
 * The line under a "couldn't load" title: check the connection only when no
 * answer came back. A server that answered with an error is not the
 * customer's connection, so it is not blamed on it.
 */
export function loadErrorHintKey(error: unknown): 'app.common.checkConnection' | 'app.common.serverProblem' {
  return isConnectionError(error) ? 'app.common.checkConnection' : 'app.common.serverProblem';
}
