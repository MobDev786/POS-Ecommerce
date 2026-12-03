import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { TableLink } from './tableLink';

/**
 * The table a scanned QR code seated the customer at.
 *
 * `pendingTable` is set the moment a code arrives — before any location check
 * or choice between calling a waiter and ordering. The dine-in flow reads it,
 * acts on it, and clears it. Not persisted: a table belongs to this visit, and
 * a code scanned yesterday must not reopen tomorrow.
 */
export type DineInState = {
  pendingTable: TableLink | null;
  /** Set when a table link arrived but could not be read. */
  linkError: 'invalid' | null;
};

const initialState: DineInState = {
  pendingTable: null,
  linkError: null,
};

const dineInSlice = createSlice({
  name: 'dineIn',
  initialState,
  reducers: {
    tableLinkReceived: (state, action: PayloadAction<TableLink>) => {
      state.pendingTable = action.payload;
      state.linkError = null;
    },
    tableLinkRejected: state => {
      state.pendingTable = null;
      state.linkError = 'invalid';
    },
    tableLinkCleared: () => initialState,
  },
});

export const { tableLinkReceived, tableLinkRejected, tableLinkCleared } = dineInSlice.actions;
export const dineInReducer = dineInSlice.reducer;

type RootSlice = { dineIn: DineInState };
export const selectPendingTable = (state: RootSlice) => state.dineIn.pendingTable;
export const selectTableLinkError = (state: RootSlice) => state.dineIn.linkError;
