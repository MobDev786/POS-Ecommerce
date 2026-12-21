import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import type { setupListeners } from '@reduxjs/toolkit/query';
import { connectionChanged } from './networkSlice';

type Handlers = Parameters<NonNullable<Parameters<typeof setupListeners>[1]>>[1];
type Dispatch = Parameters<NonNullable<Parameters<typeof setupListeners>[1]>>[0];

/** Asks RTK Query to load every open screen again, as on reconnecting. */
let reload: (() => void) | null = null;

/** The banner's Retry: checks the connection again and reloads what is on screen now. */
export const retryConnection = () => {
  NetInfo.refresh().catch(() => undefined);
  reload?.();
};

/** Connected, unless NetInfo is sure it is not (unknown counts as connected). */
const isConnected = (state: NetInfoState) => state.isConnected !== false && state.isInternetReachable !== false;

/**
 * setupListeners' handler: follows the phone's connection with NetInfo,
 * telling the offline banner, and RTK Query so open screens reload as soon as
 * the phone is back online.
 */
export function listenToConnection(dispatch: Dispatch, { onOnline, onOffline }: Handlers): () => void {
  reload = () => dispatch(onOnline());
  let last: boolean | null = null;
  return NetInfo.addEventListener(state => {
    const connected = isConnected(state);
    if (connected === last) {
      return;
    }
    last = connected;
    dispatch(connectionChanged(connected));
    dispatch(connected ? onOnline() : onOffline());
  });
}
