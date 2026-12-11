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
 * The reservation waiting for the restaurant, kept on the phone so reopening
 * the app picks the wait up again, and the answer once it comes. Only
 * `pending` is persisted; an answer is for this launch.
 */
export type ReservationsState = {
  pending: PendingReservation | null;
  answer: AnsweredReservation | null;
};

const initialState: ReservationsState = { pending: null, answer: null };

const reservationsSlice = createSlice({
  name: 'reservations',
  initialState,
  reducers: {
    reservationSent: (state, action: PayloadAction<PendingReservation>) => {
      state.pending = action.payload;
      state.answer = null;
    },
    /** The restaurant answered. Only the reservation still waiting counts, so an answer lands once. */
    reservationAnswered: (state, action: PayloadAction<{ id: string; answer: ReservationAnswer }>) => {
      const { id, answer } = action.payload;
      if (state.pending?.id !== id) {
        return;
      }
      state.answer = { reservation: state.pending, status: answer.status, reason: answer.reason, tables: answer.tables };
      state.pending = null;
    },
    /** A screen has shown the answer. */
    answerSeen: state => {
      state.answer = null;
    },
    /** Forget the wait without an answer (it is long past). */
    pendingDropped: state => {
      state.pending = null;
    },
  },
});

export const { reservationSent, reservationAnswered, answerSeen, pendingDropped } = reservationsSlice.actions;
export const reservationsReducer = reservationsSlice.reducer;

type RootSlice = { reservations: ReservationsState };
export const selectPendingReservation = (state: RootSlice) => state.reservations.pending;
export const selectReservationAnswer = (state: RootSlice) => state.reservations.answer;
