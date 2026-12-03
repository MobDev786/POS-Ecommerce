import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { LatLng } from '../../services/remote/mappers/dineIn';
import type { MerchantId } from '../../types';
import type { ParsedLink } from './tableLink';

/**
 * Dine-in state: a link waiting to be acted on, and the table the customer is
 * seated at.
 *
 * `pendingLink` is set the moment a table link arrives and cleared once the
 * landing screen has taken it — never persisted. `table` is persisted (see the
 * store) so a restart keeps the customer at their table, but it expires: a
 * code scanned yesterday must not reopen today.
 */
export type TableSession = {
  tableId: number;
  floorId: number | null;
  /** From GetAllStoresWithProducts; every table call needs it. */
  siteHash: string;
  storeRequestID: number;
  outletId: number;
  businessTypeId: number;
  merchantId: MerchantId;
  restaurantName: string;
  /** The outlet's position, for re-checking location before an action. */
  coordinates: LatLng | null;
  /** Epoch ms when the table was taken. */
  startedAt: number;
};

/** What the landing screen hands the restaurant screen: a session minus siteHash and time. */
export type TableArrival = Omit<TableSession, 'siteHash' | 'startedAt'>;

export type DineInState = {
  pendingLink: ParsedLink | null;
  table: TableSession | null;
};

export const TABLE_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const initialState: DineInState = {
  pendingLink: null,
  table: null,
};

const dineInSlice = createSlice({
  name: 'dineIn',
  initialState,
  reducers: {
    linkReceived: (state, action: PayloadAction<ParsedLink>) => {
      state.pendingLink = action.payload;
    },
    linkHandled: state => {
      state.pendingLink = null;
    },
    tableStarted: (state, action: PayloadAction<TableSession>) => {
      state.table = action.payload;
    },
    tableEnded: state => {
      state.table = null;
    },
  },
});

export const { linkReceived, linkHandled, tableStarted, tableEnded } = dineInSlice.actions;
export const dineInReducer = dineInSlice.reducer;

type RootSlice = { dineIn: DineInState };

export const selectPendingLink = (state: RootSlice) => state.dineIn.pendingLink;

/** The table the customer is at, or null once it has expired. */
export const selectActiveTable = (
  state: RootSlice,
  now: number = Date.now(),
): TableSession | null => {
  const table = state.dineIn.table;
  return table && now - table.startedAt <= TABLE_SESSION_TTL_MS ? table : null;
};
