import { useEffect } from 'react';
import { Linking } from 'react-native';

import { useAppDispatch } from '../../store/hooks';
import { linkReceived } from './dineInSlice';
import { parseTableLink } from './tableLink';

/**
 * Turns table links into a pending link in the dine-in slice, whichever way
 * they arrive:
 *
 * - the link launched the app (phone camera scan, app was closed) — read once
 *   from Linking.getInitialURL();
 * - the link arrived while the app was running — the 'url' event.
 *
 * Links that are not table links are left alone for other handlers. The link
 * itself is never logged: its ids are not for release logs.
 */
export function useTableLinks() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const handleUrl = (url: string | null | undefined) => {
      if (!url) {
        return;
      }
      const parsed = parseTableLink(url);
      if (parsed.kind !== 'not-a-table-link') {
        dispatch(linkReceived(parsed));
      }
    };

    let cancelled = false;
    Linking.getInitialURL()
      .then(url => {
        if (!cancelled) {
          handleUrl(url);
        }
      })
      .catch(() => undefined);

    const subscription = Linking.addEventListener('url', ({ url }) => handleUrl(url));

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [dispatch]);
}
