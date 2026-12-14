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
  /**
   * When each table may call a waiter again (epoch ms), by tableKey. Kept
   * apart from `table` so a re-scan of the same table keeps its cooldown, and
   * persisted so a reload does too.
   */
  waiterCalls: Record<string, number>;
};

/** One table at one store: "siteHash:floor:table". */
export const tableKey = ({
  siteHash,
  floorId,
  tableId,
}: Pick<TableSession, 'siteHash' | 'floorId' | 'tableId'>): string =>
  `${siteHash}:${floorId ?? '-'}:${tableId}`;

export const TABLE_SESSION_TTL_MS = 4 * 60 * 60 * 1000;

const initialState: DineInState = {
  pendingLink: null,
  table: null,
  waiterCalls: {},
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
    /**
     * A table link landed. A waiter countdown still running is kept (opening
     * the link again must not skip it), but one that already ran out is
     * dropped, so a fresh landing offers "Call the waiter", not "Call again".
     */
    tableStarted: (state, action: PayloadAction<TableSession>) => {
      state.table = action.payload;
      const now = action.payload.startedAt;
      const kept: Record<string, number> = {};
      for (const [key, until] of Object.entries(state.waiterCalls ?? {})) {
        if (until > now) {
          kept[key] = until;
        }
      }
      state.waiterCalls = kept;
    },
    tableEnded: state => {
      state.table = null;
    },
    /** A waiter call went through; `now` prunes cooldowns that are over. */
    waiterCalled: (state, action: PayloadAction<{ key: string; until: number; now: number }>) => {
      const { key, until, now } = action.payload;
      const kept: Record<string, number> = {};
      for (const [other, otherUntil] of Object.entries(state.waiterCalls ?? {})) {
        if (otherUntil > now) {
          kept[other] = otherUntil;
        }
      }
      kept[key] = until;
      state.waiterCalls = kept;
    },
  },
});

export const { linkReceived, linkHandled, tableStarted, tableEnded, waiterCalled } =
  dineInSlice.actions;
export const dineInReducer = dineInSlice.reducer;

type RootSlice = { dineIn: DineInState };

export const selectPendingLink = (state: RootSlice) => state.dineIn.pendingLink;

/** When this table may call a waiter again; 0 when it may now. */
export const selectWaiterUntil = (state: RootSlice, key: string): number =>
  state.dineIn.waiterCalls?.[key] ?? 0;

/** The table the customer is at, or null once it has expired. */
export const selectActiveTable = (
  state: RootSlice,
  now: number = Date.now(),
): TableSession | null => {
  const table = state.dineIn.table;
  return table && now - table.startedAt <= TABLE_SESSION_TTL_MS ? table : null;
};
