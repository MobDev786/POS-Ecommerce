import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { MerchantId } from '../../types';
import type { ReservationAnswer } from './reservationRules';

/** A reservation the restaurant has been sent, as the confirmed screen shows it. */
export type ReservationResult = {
  id: string;
  merchantId: MerchantId;
  restaurantName: string;
  date: string;
  time: string;
  guests: number;
  table: { id: string; seats: number; label: string };
  guestName: string;
  phone: string;
  occasion: string;
  specialRequest: string;
  createdAt: string;
  /** Tables the restaurant named when it confirmed, if it did. */
  tables?: string[];
};

/** One still waiting for the restaurant: what reconnecting and catching up need. */
export type PendingReservation = ReservationResult & {
  siteHash: string;
  /** The encrypted outlet id the reservation was sent with. */
  outletId: string;
  scheduleId: number;
  scheduleType: string;
};

export type AnsweredReservation = { reservation: PendingReservation } & Pick<ReservationAnswer, 'status' | 'reason' | 'tables'>;

/**
 * The reservation requests waiting for the restaurant, kept on the phone so
 * reopening the app picks each wait up again, and the latest answer once it
 * comes. Several can wait at once, even at one restaurant (a second table, a
 * second evening). Only `waiting` is persisted; an answer is for this launch.
 */
export type ReservationsState = {
  /** Requests still waiting, oldest first. */
  waiting: PendingReservation[];
  answer: AnsweredReservation | null;
};

const initialState: ReservationsState = { waiting: [], answer: null };

const reservationsSlice = createSlice({
  name: 'reservations',
  initialState,
  reducers: {
    reservationSent: (state, action: PayloadAction<PendingReservation>) => {
      const sent = action.payload;
      state.waiting = [...(state.waiting ?? []).filter(waiting => waiting.id !== sent.id), sent];
      state.answer = null;
    },
    /** The restaurant answered. Only a reservation still waiting counts, so an answer lands once. */
    reservationAnswered: (state, action: PayloadAction<{ id: string; answer: ReservationAnswer }>) => {
      const { id, answer } = action.payload;
      const reservation = (state.waiting ?? []).find(waiting => waiting.id === id);
      if (!reservation) {
        return;
      }
      state.answer = { reservation, status: answer.status, reason: answer.reason, tables: answer.tables };
      state.waiting = state.waiting.filter(waiting => waiting.id !== id);
    },
    /** A screen has shown the answer. */
    answerSeen: state => {
      state.answer = null;
    },
    /** Forget one wait without an answer (it is long past). */
    pendingDropped: (state, action: PayloadAction<string>) => {
      state.waiting = (state.waiting ?? []).filter(waiting => waiting.id !== action.payload);
    },
  },
});

export const { reservationSent, reservationAnswered, answerSeen, pendingDropped } = reservationsSlice.actions;
export const reservationsReducer = reservationsSlice.reducer;

/**
 * Saved state from the version that kept one request as `pending`: that
 * request becomes the first in `waiting`.
 */
export function migrateReservations<S extends { pending?: PendingReservation | null; waiting?: PendingReservation[] }>(
  state: S | undefined,
): S | undefined {
  if (!state || Array.isArray(state.waiting)) {
    return state;
  }
  const { pending, ...rest } = state;
  return { ...rest, waiting: pending ? [pending] : [] } as unknown as S;
}

type RootSlice = { reservations: ReservationsState };
const NONE: PendingReservation[] = [];
export const selectWaitingReservations = (state: RootSlice) => state.reservations.waiting ?? NONE;
export const selectWaitingReservation = (state: RootSlice, id: string | undefined) =>
  id ? selectWaitingReservations(state).find(waiting => waiting.id === id) ?? null : null;
export const selectReservationAnswer = (state: RootSlice) => state.reservations.answer;
/** Requests waiting at one restaurant. A new list each call: use it inside useMemo, not useAppSelector. */
export const selectWaitingAt = (state: RootSlice, merchantId: string) =>
  selectWaitingReservations(state).filter(waiting => waiting.merchantId === merchantId);
