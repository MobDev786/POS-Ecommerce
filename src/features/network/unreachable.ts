import type { ApiError } from '../../services/api/baseQuery';

/**
 * A failure that says nothing about the request itself: no answer at all
 * (offline, or the server unreachable), a time-out, or the server failing.
 * Only these fall back to a saved page and raise the offline notice.
 */
export const isUnreachable = (error: ApiError): boolean =>
  error.status === 0 || error.status === 408 || error.status >= 500;
