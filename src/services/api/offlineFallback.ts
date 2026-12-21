import type { ApiError, ApiRequest } from './baseQuery';
import { isCacheable, type OfflineCache } from './offlineCache';
import { serverReached, serverUnreachable } from '../../features/network/networkSlice';
import { isUnreachable } from '../../features/network/unreachable';

type Result = { data: unknown } | { error: ApiError };

/**
 * Runs one request with the offline rules around it: a page that loads is
 * saved and tells the banner the server answered; a page that cannot be
 * reached raises the banner and is answered from its saved copy, if any.
 */
export async function withOfflineFallback(
  args: ApiRequest,
  run: () => Promise<Result>,
  { cache, dispatch }: { cache: OfflineCache; dispatch: (action: unknown) => unknown },
): Promise<Result> {
  const result = await run();

  if ('data' in result) {
    dispatch(serverReached());
    if (isCacheable(args)) {
      cache.save(args, result.data).catch(() => undefined);
    }
    return result;
  }

  if (!isUnreachable(result.error)) {
    return result;
  }
  dispatch(serverUnreachable());
  if (!isCacheable(args)) {
    return result;
  }
  const saved = await cache.read(args);
  return saved === undefined ? result : { data: saved };
}
