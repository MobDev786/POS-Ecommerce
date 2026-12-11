import { fetchBookings } from './reservationApi';
import { watchReservation, type ConnectionFactory, type HubName } from './reservationHubs';
import { catchUpStatus, readAvailability, weekRange, type ReservationAnswer } from './reservationRules';
import type { PendingReservation } from './reservationsSlice';

export type CatchUpFetch = typeof fetchBookings;

/**
 * Asks GetReservations about the pending reservation's week: has it been
 * answered while nobody was listening? Errors are only logged.
 */
export async function checkPendingReservation(
  pending: PendingReservation,
  token: string | null,
  fetch: CatchUpFetch = fetchBookings,
): Promise<ReservationAnswer | null> {
  try {
    const response = await fetch(
      pending.siteHash,
      {
        reservationScheduleId: pending.scheduleId,
        outletId: pending.outletId,
        ...weekRange(pending.date),
        scheduleType: pending.scheduleType,
      },
      token,
    );
    const read = readAvailability(response);
    return 'bookings' in read ? catchUpStatus(read.bookings, pending.id) : null;
  } catch (error) {
    if (__DEV__) {
      console.warn('[reservations] catch-up failed', String(error));
    }
    return null;
  }
}

export type PendingWatchOptions = {
  pending: PendingReservation;
  token: string | null;
  onAnswer: (answer: ReservationAnswer, source: HubName | 'catch-up') => void;
  onLiveChange: (live: boolean) => void;
  build?: ConnectionFactory;
  fetch?: CatchUpFetch;
};

/**
 * Listens on both hubs while a reservation waits, and catches up whenever the
 * tracking hub (re)connects or `catchUp` is called (the app came back to the
 * foreground). Both hubs can send the same answer: it is passed on once.
 */
export function startPendingWatch({ pending, token, onAnswer, onLiveChange, build, fetch }: PendingWatchOptions) {
  let handled = false;
  let stopped = false;
  const answer = (value: ReservationAnswer, source: HubName | 'catch-up') => {
    if (handled || stopped) {
      return;
    }
    handled = true;
    onAnswer(value, source);
  };

  const catchUp = async () => {
    const found = await checkPendingReservation(pending, token, fetch);
    if (found) {
      answer(found, 'catch-up');
    }
  };

  const stopHubs = watchReservation(
    {
      siteHash: pending.siteHash,
      pendingId: () => (handled ? null : pending.id),
      onAnswer: answer,
      onConnected: () => {
        catchUp();
      },
      onLiveChange: live => {
        if (!stopped) {
          onLiveChange(live);
        }
      },
    },
    build,
  );

  return {
    catchUp,
    stop: () => {
      stopped = true;
      stopHubs();
    },
  };
}
