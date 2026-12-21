import { createSlice } from '@reduxjs/toolkit';

/**
 * Whether the app can reach Buzztill. `connected` follows the phone's
 * connection (NetInfo); `serverReachable` follows the calls themselves, so a
 * server that is down is told apart from a phone that is offline.
 */
export type NetworkState = { connected: boolean; serverReachable: boolean };

const initialState: NetworkState = { connected: true, serverReachable: true };

const networkSlice = createSlice({
  name: 'network',
  initialState,
  reducers: {
    connectionChanged(state, action: { payload: boolean }) {
      state.connected = action.payload;
    },
    serverReached(state) {
      state.serverReachable = true;
    },
    serverUnreachable(state) {
      state.serverReachable = false;
    },
  },
});

export const { connectionChanged, serverReached, serverUnreachable } = networkSlice.actions;
export const networkReducer = networkSlice.reducer;

export type OfflineNotice = 'offline' | 'serverDown' | null;

/** What the banner says, if anything: the phone's connection is blamed first. */
export const selectOfflineNotice = (state: { network: NetworkState }): OfflineNotice =>
  !state.network.connected ? 'offline' : state.network.serverReachable ? null : 'serverDown';
