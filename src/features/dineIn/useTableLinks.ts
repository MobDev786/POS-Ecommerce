import { useEffect } from 'react';
import { Linking } from 'react-native';

import { useAppDispatch } from '../../store/hooks';
import { tableLinkReceived, tableLinkRejected } from './dineInSlice';
import { parseTableLink } from './tableLink';

/**
 * Turns table QR links into dine-in state, whichever way they arrive:
 *
 * - the link launched the app (phone camera scan, app was closed) — read once
 *   from Linking.getInitialURL();
 * - the link arrived while the app was running — the 'url' event.
 *
 * Links that are not table links are left alone for other handlers. An
 * in-app scanner should call `handleTableUrl` from here too, so a scanned
 * code and a tapped link take the same path.
 */
export function useTableLinks() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const handleTableUrl = (url: string | null | undefined) => {
      if (!url) {
        return;
      }
      const result = parseTableLink(url);
      if (result.ok) {
        dispatch(tableLinkReceived(result.table));
      } else if (result.reason === 'invalid') {
        dispatch(tableLinkRejected());
      }
    };

    let cancelled = false;
    Linking.getInitialURL()
      .then(url => {
        if (!cancelled) {
          handleTableUrl(url);
        }
      })
      .catch(() => undefined);

    const subscription = Linking.addEventListener('url', ({ url }) => handleTableUrl(url));

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [dispatch]);
}
