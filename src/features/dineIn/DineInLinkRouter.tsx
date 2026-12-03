import { useEffect } from 'react';

import { navigationRef } from '../../navigation/navigationRef';
import { useAppSelector } from '../../store/hooks';
import { selectPendingLink } from './dineInSlice';

/**
 * Opens the landing screen whenever a table link is waiting. Lives inside the
 * NavigationContainer so it can navigate whichever screen is showing — a link
 * can arrive at any time, including before the first screen has mounted.
 */
export function DineInLinkRouter({ isNavigationReady }: { isNavigationReady: boolean }) {
  const pending = useAppSelector(selectPendingLink);

  useEffect(() => {
    if (!pending || !isNavigationReady || !navigationRef.isReady()) {
      return;
    }
    if (navigationRef.getCurrentRoute()?.name !== 'TableLink') {
      navigationRef.navigate('TableLink');
    }
  }, [pending, isNavigationReady]);

  return null;
}
