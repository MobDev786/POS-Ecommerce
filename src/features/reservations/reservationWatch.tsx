import { useEffect, useRef, useState } from 'react';
import { AppState, Vibration } from 'react-native';

import { toastBus } from '../../components/ui/toastBus';
import { t } from '../../i18n/setup';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { formatReservationDate } from '../../utils';
import { checkPendingReservation, startPendingWatch } from './pendingWatch';
import type { ReservationAnswer } from './reservationRules';
import { pendingDropped, reservationAnswered, selectWaitingReservations, type PendingReservation } from './reservationsSlice';
import { useAccessToken } from './useReservationBooking';

/** A short buzz for good news, a double one for bad (the web plays a sound). */
export const answerFeedback = (status: ReservationAnswer['status']) => {
  try {
    Vibration.vibrate(status === 'confirmed' ? 80 : [0, 90, 80, 90]);
  } catch {
    // No vibration on this device: the toast and the screen still say it.
  }
};

/** Records the answer, and says it: a toast (once per reservation) and a buzz. */
export function useAnswerReservation() {
  const dispatch = useAppDispatch();
  return (pending: PendingReservation, answer: ReservationAnswer) => {
    dispatch(reservationAnswered({ id: pending.id, answer }));
    answerFeedback(answer.status);
    toastBus.show(
      answer.status === 'confirmed'
        ? {
            key: `reservation-${pending.id}`,
            type: 'success',
            title: t('reservationPage.confirmation.confirmed'),
            message: t('app.reservations.confirmedToast', {
              restaurant: pending.restaurantName,
              count: pending.guests,
              date: formatReservationDate(pending.date),
              time: pending.time,
            }),
          }
        : {
            key: `reservation-${pending.id}`,
            type: 'error',
            title: t('reservationPage.rejectedTitle'),
            message: t('app.reservations.notAcceptedMessage'),
          },
    );
  };
}

/**
 * While the pending screen is open: both hubs, plus a catch-up whenever the
 * tracking hub (re)connects or the app comes back to the foreground. Returns
 * whether live updates work.
 */
export function usePendingWatch(pending: PendingReservation | null) {
  const token = useAccessToken();
  const answer = useAnswerReservation();
  const answerRef = useRef(answer);
  answerRef.current = answer;
  const [live, setLive] = useState(true);
  const id = pending?.id;

  useEffect(() => {
    if (!pending) {
      return;
    }
    setLive(true);
    const session = startPendingWatch({
      pending,
      token,
      onAnswer: value => answerRef.current(pending, value),
      onLiveChange: setLive,
    });
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        session.catchUp();
      }
    });
    return () => {
      subscription.remove();
      session.stop();
    };
    // One connection per reservation: the id is what matters, not the object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  return live;
}

/** A wait past this long after the booked time is dropped rather than checked forever. */
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const isStale = (pending: PendingReservation, now: number) => {
  const at = new Date(`${pending.date}T00:00:00`).getTime();
  return Number.isFinite(at) && now - at > STALE_AFTER_MS * 2;
};

/**
 * Mounted at the root. Every reservation saved as waiting is checked when the
 * app starts and whenever it returns to the foreground, so an answer that came
 * while the app was closed still arrives.
 */
export function ReservationCatchUp() {
  const waiting = useAppSelector(selectWaitingReservations);
  return (
    <>
      {waiting.map(pending => (
        <PendingCatchUp key={pending.id} pending={pending} />
      ))}
    </>
  );
}

function PendingCatchUp({ pending }: { pending: PendingReservation }) {
  const token = useAccessToken();
  const dispatch = useAppDispatch();
  const answer = useAnswerReservation();
  const answerRef = useRef(answer);
  answerRef.current = answer;
  const id = pending.id;

  useEffect(() => {
    if (isStale(pending, Date.now())) {
      dispatch(pendingDropped(pending.id));
      return;
    }
    const check = async () => {
      const found = await checkPendingReservation(pending, token);
      if (found) {
        answerRef.current(pending, found);
      }
    };
    check();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        check();
      }
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  return null;
}
