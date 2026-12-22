import { createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';

import { sessionStarted, signedOut } from '../features/auth/authSlice';
import { apiSlice } from '../services/api';
import { isPersonal } from '../services/api/offlineCache';
import { offlineCache } from '../services/api/offlineStore';

/**
 * Drops all server data when someone signs in or out, so the next customer on
 * this phone never sees the last one's orders from the cache, nor from the
 * copy saved for offline use.
 */
export const sessionReset = createListenerMiddleware();

sessionReset.startListening({
  matcher: isAnyOf(signedOut, sessionStarted),
  effect: (_, api) => {
    api.dispatch(apiSlice.util.resetApiState());
    offlineCache.forget(isPersonal).catch(() => undefined);
  },
});
