import type { ApiError } from '../../services/api/baseQuery';

/**
 * Statuses that mean Buzztill was not reached: no answer at all (offline, or
 * the server not answering), a time-out, or the server out of service (503)
 * or behind a gateway that gave up waiting (504).
 *
 * A server that answered this one request with a failure (500), an answer the
 * app could not read (502) and a call the app does not make yet (501, from
 * the gateway itself) are not: Buzztill was reached, or never asked.
 */
const UNREACHABLE_STATUSES = new Set([0, 408, 503, 504]);

/**
 * A failure that says nothing about the request itself. Only these fall back
 * to a saved page and raise the offline notice.
 */
export const isUnreachable = (error: ApiError): boolean => UNREACHABLE_STATUSES.has(error.status);
