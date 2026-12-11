import { REMOTE } from '../../services/remote/endpoints';
import { remoteRequest, isSuccessCode, RemoteError } from '../../services/remote/httpClient';
import { decodeMerchantId } from '../../services/remote/mappers/common';
import type { MerchantId } from '../../types';

/**
 * The reservation calls, sent through the app's API client (same base URL and
 * headers as every other v1 call). They answer raw envelopes: what the answers
 * mean is reservationRules' job.
 */

const siteQuery = (siteHash: string) => `?siteHash=${encodeURIComponent(siteHash)}`;

/** The store record a reservation is built from (GetAllStoresWithProducts, one product). */
export async function fetchReservationStore(merchantId: MerchantId, token: string | null): Promise<Record<string, unknown> | null> {
  const { businessTypeID, storeRequestID, outletID } = decodeMerchantId(merchantId);
  const envelope = await remoteRequest<{ stores?: Record<string, unknown>[] }>({
    endpoint: REMOTE.stores.withProducts,
    body: { businessTypeID, storeRequestID, outletID, currentPageNo: 1, pageSize: 20, productPageNo: 1, productPageSize: 1 },
    token,
  });
  if (!isSuccessCode(envelope.msgCode)) {
    throw new RemoteError(400, envelope.msgDescription ?? 'Something went wrong. Please try again.');
  }
  return envelope.data?.stores?.[0] ?? null;
}

const SCHEDULE_TTL_MS = 60_000;
const scheduleCache = new Map<string, { at: number; answer: Promise<unknown> }>();

/** GetReservationSchedules, kept for a minute per request as the web keeps it. */
export function fetchSchedules(siteHash: string, reservationScheduleId: unknown, token: string | null): Promise<unknown> {
  const body = {
    reservationScheduleId: reservationScheduleId ?? null,
    pageNumber: 1,
    pageSize: 10,
    outletId: '',
    schedulerName: '',
    outletSearch: '',
    searchText: '',
    sellAttributeID: '',
  };
  const key = `${siteHash}|${JSON.stringify(body)}`;
  const cached = scheduleCache.get(key);
  if (cached && Date.now() - cached.at < SCHEDULE_TTL_MS) {
    return cached.answer;
  }
  const answer = remoteRequest({ endpoint: REMOTE.reservations.schedules, suffix: siteQuery(siteHash), body, token });
  const entry = { at: Date.now(), answer };
  scheduleCache.set(key, entry);
  // A failed load is not kept, so Try again really tries again.
  answer.catch(() => {
    if (scheduleCache.get(key) === entry) {
      scheduleCache.delete(key);
    }
  });
  return answer;
}

export type BookingsQuery = {
  reservationScheduleId: number;
  outletId: string;
  startDate: string;
  endDate: string;
  scheduleType: string;
};

const inFlight = new Map<string, Promise<unknown>>();

/** GetReservations for a week. Identical requests in flight share one call; answers aren't kept. */
export function fetchBookings(siteHash: string, query: BookingsQuery, token: string | null): Promise<unknown> {
  const body = { ...query, floorId: '' };
  const key = `${siteHash}|${JSON.stringify(body)}`;
  const running = inFlight.get(key);
  if (running) {
    return running;
  }
  const call = remoteRequest({ endpoint: REMOTE.reservations.bookings, suffix: siteQuery(siteHash), body, token }).finally(() =>
    inFlight.delete(key),
  );
  inFlight.set(key, call);
  return call;
}

/** CreateReservations. Makes a real booking at the restaurant. */
export const createReservation = (siteHash: string, body: unknown, token: string | null): Promise<unknown> =>
  remoteRequest({ endpoint: REMOTE.reservations.create, suffix: siteQuery(siteHash), body, token });

/** Test seam: forget cached schedules. */
export const resetReservationCaches = () => {
  scheduleCache.clear();
  inFlight.clear();
};
