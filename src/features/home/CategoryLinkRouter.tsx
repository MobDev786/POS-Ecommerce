import { useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { navigationRef } from '../../navigation/navigationRef';
import { parseCategoryLink } from './categoryLink';

/**
 * Opens the category page for a /category/<slug or id> link, whether the link
 * launched the app or arrived while it ran. The page resolves the part
 * through the cached GetBusinessTypes list, and says so when nothing matches.
 */
export function CategoryLinkRouter({ isNavigationReady }: { isNavigationReady: boolean }) {
  const [pending, setPending] = useState<string>();

  useEffect(() => {
    const handleUrl = (url: string | null | undefined) => {
      const part = url ? parseCategoryLink(url) : undefined;
      if (part) {
        setPending(part);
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
  }, []);

  useEffect(() => {
    if (!pending || !isNavigationReady || !navigationRef.isReady()) {
      return;
    }
    // `kind` is a placeholder until the page has resolved the category.
    navigationRef.navigate('MerchantList', { kind: 'market', categoryLink: pending });
    setPending(undefined);
  }, [pending, isNavigationReady]);

  return null;
}
