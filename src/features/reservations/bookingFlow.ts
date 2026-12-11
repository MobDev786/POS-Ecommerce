import { createReservation } from './reservationApi';
import {
  createReservationBody,
  CREATE_FAILED,
  readCreateResult,
  reservationValues,
  type ReservationInput,
  type ReservationTable,
} from './reservationRules';
import type { PendingReservation, ReservationResult } from './reservationsSlice';
import type { ProgressStep } from '../orders/orderProgress';
import type { MerchantId } from '../../types';

/** A reservation's steps on the tracking screen: sent, the restaurant confirms, table reserved. */
export function reservationSteps(
  stage: 'waiting' | 'confirmed',
  labels: { sent: string; confirms: string; reserved: string },
): ProgressStep[] {
  const confirmed = stage === 'confirmed';
  return [
    { key: 'sent', label: labels.sent, state: 'done', icon: 'check' },
    { key: 'confirms', label: labels.confirms, state: confirmed ? 'done' : 'current', icon: 'store' },
    { key: 'reserved', label: labels.reserved, state: confirmed ? 'done' : 'todo', icon: 'calendar' },
  ];
}

/** How long the app holds a table while the details are filled in. There is no hold endpoint. */
export const HOLD_SECONDS = 300;

/** Seconds left on a hold started at `startedAt` (ms); 0 once it has run out. */
export const holdSecondsLeft = (startedAt: number, now: number): number =>
  Math.max(0, HOLD_SECONDS - Math.floor((now - startedAt) / 1000));

/** "4:05", as the hold row shows it. */
export const holdClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Reserve works with good details, a hold still running, and nothing being sent. */
export const canReserve = (state: {
  detailsValid: boolean;
  holdStartedAt: number | null;
  secondsLeft: number;
  submitting: boolean;
}): boolean => state.detailsValid && state.holdStartedAt !== null && state.secondsLeft > 0 && !state.submitting;

/** After an error or a rejection the screen checks availability again (and restarts the hold). */
export const retriesAvailability = (kind: SubmitOutcome['kind']): boolean => kind === 'error' || kind === 'rejected';

export type SubmitContext = {
  siteHash: string;
  token: string | null;
  input: ReservationInput;
  table: ReservationTable;
  merchantId: MerchantId;
  restaurantName: string;
  now: Date;
};

export type SubmitOutcome =
  | { kind: 'error'; message: string }
  | { kind: 'confirmed'; result: ReservationResult }
  | { kind: 'rejected'; result: ReservationResult; reason: string }
  | { kind: 'pending'; pending: PendingReservation };

/**
 * Sends the reservation and reads the answer. An error or a rejection means
 * the screen shows the message and checks availability again; a pending one
 * waits for the restaurant on the hubs.
 */
export async function submitReservation(context: SubmitContext, create = createReservation): Promise<SubmitOutcome> {
  const { input, table } = context;
  const values = reservationValues(input);
  let response: unknown;
  try {
    response = await create(context.siteHash, createReservationBody(input, values), context.token);
  } catch (error) {
    return { kind: 'error', message: error instanceof Error && error.message ? error.message : CREATE_FAILED };
  }

  const read = readCreateResult(response, input.date, input.time);
  if (read.kind === 'error') {
    return read;
  }

  const result: ReservationResult = {
    id: read.id,
    merchantId: context.merchantId,
    restaurantName: context.restaurantName,
    date: read.date,
    time: read.time,
    guests: input.guests,
    table: { id: read.tableId || table.id, seats: table.seats, label: read.tableName || table.label },
    guestName: values.guestName,
    phone: values.guestPhone,
    occasion: input.occasion,
    specialRequest: values.request,
    createdAt: context.now.toISOString(),
  };

  if (read.kind === 'confirmed') {
    return { kind: 'confirmed', result };
  }
  if (read.kind === 'rejected') {
    return { kind: 'rejected', result, reason: read.reason };
  }
  return {
    kind: 'pending',
    pending: {
      ...result,
      siteHash: context.siteHash,
      outletId: input.storeOutletId,
      scheduleId: input.scheduleId,
      scheduleType: input.schedule.scheduleType,
    },
  };
}
