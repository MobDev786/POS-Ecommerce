import { useCallback, useEffect, useRef, useState } from 'react';
import { refreshAll } from './refresh';

/**
 * Pull to refresh for a screen: `onRefresh` asks the server again for every
 * query given, and `refreshing` stays true until they are all back, so the
 * screen can show its skeleton meanwhile. Offline, the answers are the saved
 * copies (see offlineFallback) and the banner says so.
 */
export function usePullRefresh(...refetchers: Array<() => unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(refetchers);
  latest.current = refetchers;

  // The calls start once the skeleton is on screen: reading a saved page
  // offline can hold the JS thread, and the skeleton must not wait behind it.
  useEffect(() => {
    if (!refreshing) {
      return undefined;
    }
    let live = true;
    refreshAll(latest.current).finally(() => {
      if (live) {
        setRefreshing(false);
      }
    });
    return () => {
      live = false;
    };
  }, [refreshing]);

  const onRefresh = useCallback(() => setRefreshing(true), []);

  return { refreshing, onRefresh };
}
