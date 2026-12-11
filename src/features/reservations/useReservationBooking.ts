import { useCallback, useEffect, useMemo, useState } from 'react';

import { suffixId } from '../../services/remote/mappers/common';
import { decodeMerchantId } from '../../services/remote/mappers/common';
import { useAppSelector } from '../../store/hooks';
import type { MerchantId } from '../../types';
import { holdSecondsLeft } from './bookingFlow';
import { fetchBookings, fetchReservationStore, fetchSchedules } from './reservationApi';
import {
  formFieldsFor,
  outletNumber,
  outletTimings,
  pickSchedule,
  readAvailability,
  reservationOutletId,
  scheduleItems,
  scheduleTables,
  weekRange,
  type Booking,
  type DayTiming,
  type ReservationField,
  type ReservationSchedule,
  type ReservationTable,
} from './reservationRules';

export const useAccessToken = () => useAppSelector(state => state.auth.session?.accessToken ?? null);

export type ReservationSetup = {
  siteHash: string;
  outletId: number;
  /** Encrypted once for the screen: suffixId gives a new value on every call. */
  storeOutletId: string;
  restaurantName: string;
  outletName: string;
  timings: DayTiming[];
  schedule: ReservationSchedule;
  scheduleId: number;
  tables: ReservationTable[];
  fields: ReservationField[];
  durationMinutes: number;
  storeReservationName: string;
};

export type SetupState =
  | { status: 'loading' }
  | { status: 'notFound' }
  | { status: 'error'; message: string; messageKey?: string }
  | { status: 'ready'; setup: ReservationSetup };

type Loose = Record<string, unknown>;
const field = (source: unknown, key: string) => (source && typeof source === 'object' ? (source as Loose)[key] : undefined);

/**
 * The restaurant and its reservation schedule: everything the booking screen
 * needs before a date can be picked.
 */
export function useReservationSetup(merchantId: MerchantId) {
  const token = useAccessToken();
  const [state, setState] = useState<SetupState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const settle = (next: SetupState) => {
      if (!cancelled) {
        setState(next);
      }
    };
    setState({ status: 'loading' });

    (async () => {
      let store: Loose | null;
      try {
        store = await fetchReservationStore(merchantId, token);
      } catch (error) {
        settle({ status: 'error', message: error instanceof Error ? error.message : '' });
        return;
      }
      if (!store) {
        settle({ status: 'notFound' });
        return;
      }

      const siteHash = String(store.siteHash ?? '');
      const chosen = decodeMerchantId(merchantId).outletID;
      const outlets = Array.isArray(store.outlets) ? (store.outlets as Loose[]) : [];
      const timingsList = Array.isArray(store.outletTimings) ? (store.outletTimings as Loose[]) : [];
      const outletId =
        chosen ||
        outletNumber(field(store.storeInfo, 'storeOutletID')) ||
        outletNumber(outlets[0]?.storeOutletID) ||
        outletNumber(timingsList[0]?.storeOutletID);
      if (!siteHash || !outletId) {
        settle({ status: 'error', message: '', messageKey: 'app.errors.bookingsClosed' });
        return;
      }

      let schedule: ReservationSchedule | null;
      try {
        schedule = pickSchedule(scheduleItems(await fetchSchedules(siteHash, store.reservationScheduleId, token)), outletId);
      } catch {
        settle({ status: 'error', message: '', messageKey: 'app.errors.availabilityFailed' });
        return;
      }
      if (!schedule) {
        settle({ status: 'error', message: '', messageKey: 'app.errors.bookingsClosed' });
        return;
      }

      const outlet = outlets.find(item => outletNumber(item.storeOutletID) === outletId);
      const timingName = timingsList.find(item => outletNumber(item.storeOutletID) === outletId)?.outletName;
      const restaurantName = String(store.storeName ?? '');
      settle({
        status: 'ready',
        setup: {
          siteHash,
          outletId,
          storeOutletId: reservationOutletId(outletId, id => suffixId(id)),
          restaurantName,
          outletName: String(outlet?.outletName ?? field(store.storeInfo, 'outletName') ?? timingName ?? '') || restaurantName,
          timings: outletTimings(store.outletTimings, outletId),
          schedule,
          scheduleId: Number(schedule.reservationScheduleId ?? store.reservationScheduleId ?? 0),
          tables: scheduleTables(schedule, outletId),
          fields: formFieldsFor(schedule.formFields),
          durationMinutes: Number(store.reservationDuration ?? 60) || 60,
          storeReservationName: String(store.reservationName ?? ''),
        },
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [merchantId, token, attempt]);

  const reload = useCallback(() => setAttempt(value => value + 1), []);
  return { state, reload };
}

export type WeekBookings = {
  /** Monday of the week these bookings are for. */
  week: string | null;
  bookings: Booking[] | null;
  error: string | null;
  loading: boolean;
};

/**
 * The week's bookings around the chosen date. Asked again when the week
 * changes (not each day inside it) and on every retry; a late answer for a
 * week no longer shown is dropped.
 */
export function useWeekBookings(setup: ReservationSetup | null, date: string, retry: number): WeekBookings {
  const token = useAccessToken();
  const { startDate, endDate } = weekRange(date);
  const [state, setState] = useState<WeekBookings>({ week: null, bookings: null, error: null, loading: false });

  const siteHash = setup?.siteHash;
  const outletId = setup?.storeOutletId;
  const scheduleId = setup?.scheduleId;
  const scheduleType = setup?.schedule.scheduleType;

  useEffect(() => {
    if (!siteHash || !outletId || !scheduleType || !scheduleId) {
      return;
    }
    let cancelled = false;
    setState(current => ({ ...current, loading: true, error: null }));
    fetchBookings(siteHash, { reservationScheduleId: scheduleId, outletId, startDate, endDate, scheduleType }, token)
      .then(response => {
        if (cancelled) {
          return;
        }
        const read = readAvailability(response);
        setState(
          'bookings' in read
            ? { week: startDate, bookings: read.bookings, error: null, loading: false }
            : { week: null, bookings: null, error: read.error, loading: false },
        );
      })
      .catch(() => {
        if (!cancelled) {
          setState({ week: null, bookings: null, error: '', loading: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [siteHash, outletId, scheduleId, scheduleType, startDate, endDate, retry, token]);

  return state;
}

/**
 * The local five-minute hold: running while `active`, started afresh whenever
 * `key` (date, time, party size, retry) changes.
 */
export function useHold(active: boolean, key: string) {
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const at = active ? Date.now() : null;
    setStartedAt(at);
    setNow(at ?? Date.now());
  }, [active, key]);

  useEffect(() => {
    if (startedAt === null) {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  const secondsLeft = startedAt === null ? 0 : holdSecondsLeft(startedAt, now);
  return useMemo(() => ({ startedAt, secondsLeft, expired: startedAt !== null && secondsLeft === 0 }), [startedAt, secondsLeft]);
}
