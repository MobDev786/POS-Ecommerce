import type { MerchantId } from '../src/types';
import type { HubConnection } from '@microsoft/signalr';

import {
  canReserve,
  holdClock,
  holdSecondsLeft,
  HOLD_SECONDS,
  reservationSteps,
  retriesAvailability,
  submitReservation,
  type SubmitContext,
} from '../src/features/reservations/bookingFlow';
import { startPendingWatch } from '../src/features/reservations/pendingWatch';
import { RESERVATION_HUB_URL, RESERVATION_TRACKING_HUB_URL } from '../src/features/reservations/reservationHubs';
import { HUB_RETRY_DELAYS_MS } from '../src/services/hubRetry';
import { formFieldsFor, type ReservationSchedule } from '../src/features/reservations/reservationRules';
import {
  migrateReservations,
  pendingDropped,
  reservationAnswered,
  reservationSent,
  reservationsReducer,
  selectWaitingAt,
  selectWaitingReservation,
  type PendingReservation,
} from '../src/features/reservations/reservationsSlice';

/** A stand-in hub connection the test drives by hand. */
class FakeHub {
  handlers = new Map<string, (payload: unknown) => void>();
  reconnected: (() => void) | null = null;
  closed: (() => void) | null = null;
  stopped = false;
  constructor(public url: string, private startResult: 'ok' | 'fail') {}
  on(event: string, handler: (payload: unknown) => void) {
    this.handlers.set(event, handler);
  }
  onreconnected(handler: () => void) {
    this.reconnected = handler;
  }
  onclose(handler: () => void) {
    this.closed = handler;
  }
  start() {
    return this.startResult === 'ok' ? Promise.resolve() : Promise.reject(new Error('negotiation failed'));
  }
  stop() {
    this.stopped = true;
    return Promise.resolve();
  }
  emit(event: string, payload: unknown) {
    this.handlers.get(event)?.(payload);
  }
}

const flush = () => new Promise<void>(resolve => setImmediate(() => resolve()));

const pending: PendingReservation = {
  id: '41',
  merchantId: '20.348.1' as MerchantId,
  restaurantName: 'Antalya Kebab Luqa',
  date: '2026-12-11',
  time: '7:00 PM',
  guests: 2,
  table: { id: 't1', seats: 12, label: 'Table 4223' },
  guestName: 'Sam Borg',
  phone: '+35679123456',
  occasion: '',
  specialRequest: '',
  createdAt: '2026-12-11T10:00:00.000Z',
  siteHash: 'ya4q+KIO',
  outletId: '1&&_abc',
  scheduleId: 1,
  scheduleType: 'floorplan',
};

/** Every watch a test starts, stopped after it so no retry timer outlives the test. */
const running: { stop: () => void }[] = [];
afterEach(() => running.splice(0).forEach(session => session.stop()));

function watch(options: { start?: Record<string, 'ok' | 'fail'>; bookings?: unknown } = {}) {
  const hubs: Record<string, FakeHub> = {};
  const answers: unknown[] = [];
  const live: boolean[] = [];
  const fetch = jest.fn().mockResolvedValue(options.bookings ?? { success: true, data: [] });
  const session = startPendingWatch({
    pending,
    token: null,
    onAnswer: (answer, source) => answers.push({ ...answer, source }),
    onLiveChange: value => live.push(value),
    build: url => {
      const hub = new FakeHub(url, options.start?.[url] ?? 'ok');
      hubs[url] = hub;
      return hub as unknown as HubConnection;
    },
    fetch,
  });
  running.push(session);
  return {
    session,
    answers,
    live,
    fetch,
    a: () => hubs[RESERVATION_HUB_URL],
    b: () => hubs[RESERVATION_TRACKING_HUB_URL],
  };
}

describe('waiting for the restaurant', () => {
  it('confirms on statusId 2 from either hub, and only once', async () => {
    const run = watch();
    await flush();
    run.b().emit('ReservationStatusUpdated', { siteHash: 'ya4q+KIO', reservationGroupId: 41, statusId: 2, tables: ['T4'] });
    run.a().emit('ReservationStatus', { siteHash: 'ya4q+KIO', reservationId: '41', statusId: 2 });
    expect(run.answers).toEqual([{ status: 'confirmed', reason: '', tables: ['T4'], source: 'tracking' }]);
  });

  it('passes on a rejection with its reason', async () => {
    const run = watch();
    await flush();
    run.a().emit('ReservationStatus', { siteHash: 'ya4q+KIO', reservationId: 41, statusId: 3, message: 'Fully booked' });
    expect(run.answers).toEqual([{ status: 'rejected', reason: 'Fully booked', tables: [], source: 'reservations' }]);
  });

  it('ignores events for another restaurant or reservation', async () => {
    const run = watch();
    await flush();
    run.a().emit('ReservationStatus', { siteHash: 'other', reservationId: 41, statusId: 2 });
    run.b().emit('ReservationStatusUpdated', { siteHash: 'ya4q+KIO', reservationId: 42, statusId: 2 });
    run.a().emit('ReservationPlaced', { siteHash: 'ya4q+KIO', reservationId: 41 });
    expect(run.answers).toEqual([]);
  });

  it('catches up on connect when the week already shows it confirmed', async () => {
    const run = watch({ bookings: { success: true, data: [{ reservationId: '41', status: 'Confirmed' }] } });
    await flush();
    await flush();
    expect(run.fetch).toHaveBeenCalledWith(
      'ya4q+KIO',
      { reservationScheduleId: 1, outletId: '1&&_abc', startDate: '2026-12-07', endDate: '2026-12-13', scheduleType: 'floorplan' },
      null,
    );
    expect(run.answers).toEqual([{ status: 'confirmed', reason: '', tables: [], source: 'catch-up' }]);
  });

  it('catches up again after the tracking hub reconnects', async () => {
    const run = watch();
    await flush();
    run.fetch.mockResolvedValue({ success: true, data: [{ id: '41', status: 'Rejected', reason: 'Closed tonight' }] });
    run.b().reconnected?.();
    await flush();
    expect(run.answers).toEqual([{ status: 'rejected', reason: 'Closed tonight', tables: [], source: 'catch-up' }]);
  });

  it('reports live updates unavailable only when both hubs fail', async () => {
    const one = watch({ start: { [RESERVATION_HUB_URL]: 'fail' } });
    await flush();
    expect(one.live[one.live.length - 1]).toBe(true);

    const both = watch({ start: { [RESERVATION_HUB_URL]: 'fail', [RESERVATION_TRACKING_HUB_URL]: 'fail' } });
    await flush();
    expect(both.live[both.live.length - 1]).toBe(false);
  });

  it('reports live updates working again once a failed hub reconnects', async () => {
    const run = watch();
    await flush();
    run.a().closed?.();
    run.b().closed?.();
    expect(run.live[run.live.length - 1]).toBe(false);
    run.a().reconnected?.();
    expect(run.live[run.live.length - 1]).toBe(true);
  });

  it('starts a hub again after automatic reconnect gave up, and catches up through the tracking hub', async () => {
    // Only the retry delay is faked; flush() still needs setImmediate.
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      const run = watch();
      await flush();
      run.fetch.mockClear();
      run.a().closed?.();
      run.b().closed?.();
      expect(run.live[run.live.length - 1]).toBe(false);
      jest.advanceTimersByTime(HUB_RETRY_DELAYS_MS[0]);
      await flush();
      await flush();
      expect(run.live[run.live.length - 1]).toBe(true);
      expect(run.fetch).toHaveBeenCalledTimes(1);
      run.session.stop();
    } finally {
      jest.useRealTimers();
    }
  });

  it('disconnects both hubs when stopped, and ignores anything after', async () => {
    const run = watch();
    await flush();
    run.session.stop();
    run.a().emit('ReservationStatus', { siteHash: 'ya4q+KIO', reservationId: 41, statusId: 2 });
    expect(run.a().stopped && run.b().stopped).toBe(true);
    expect(run.answers).toEqual([]);
  });
});

describe('the saved pending reservation', () => {
  const second: PendingReservation = { ...pending, id: '42', time: '8:00 PM' };
  const elsewhere: PendingReservation = { ...pending, id: '77', merchantId: '20.999.1' as MerchantId };
  const root = (state: ReturnType<typeof reservationsReducer>) => ({ reservations: state });

  it('keeps every request still waiting, so another can be booked at the same restaurant', () => {
    let state = reservationsReducer(undefined, reservationSent(pending));
    state = reservationsReducer(state, reservationSent(second));
    state = reservationsReducer(state, reservationSent(elsewhere));
    expect(state.waiting.map(r => r.id)).toEqual(['41', '42', '77']);
    expect(selectWaitingAt(root(state), pending.merchantId).map(r => r.id)).toEqual(['41', '42']);
    expect(selectWaitingReservation(root(state), '42')?.time).toBe('8:00 PM');
  });

  it('does not list the same request twice when it is sent again', () => {
    let state = reservationsReducer(undefined, reservationSent(pending));
    state = reservationsReducer(state, reservationSent({ ...pending, guests: 4 }));
    expect(state.waiting).toHaveLength(1);
    expect(state.waiting[0].guests).toBe(4);
  });

  it('clears only the request that was answered or dropped', () => {
    let state = reservationsReducer(undefined, reservationSent(pending));
    state = reservationsReducer(state, reservationSent(second));
    state = reservationsReducer(state, reservationAnswered({ id: '42', answer: { status: 'confirmed', reason: '', tables: [] } }));
    expect(state.waiting.map(r => r.id)).toEqual(['41']);
    expect(state.answer).toMatchObject({ reservation: { id: '42' } });
    state = reservationsReducer(state, pendingDropped('41'));
    expect(state.waiting).toEqual([]);
  });

  it('carries over a request saved by the version that kept only one', () => {
    expect(migrateReservations({ pending, _persist: { version: -1, rehydrated: false } } as never)).toMatchObject({
      waiting: [pending],
    });
    expect(migrateReservations({ pending: null } as never)).toMatchObject({ waiting: [] });
    expect(migrateReservations(undefined)).toBeUndefined();
  });

  it('lands an answer once and clears the wait', () => {
    let state = reservationsReducer(undefined, reservationSent(pending));
    state = reservationsReducer(state, reservationAnswered({ id: '41', answer: { status: 'confirmed', reason: '', tables: [] } }));
    expect(state.waiting).toEqual([]);
    expect(state.answer).toMatchObject({ status: 'confirmed', reservation: { id: '41' } });

    const again = reservationsReducer(
      { ...state, answer: null },
      reservationAnswered({ id: '41', answer: { status: 'rejected', reason: 'late', tables: [] } }),
    );
    expect(again.answer).toBeNull();
  });
});

describe('the hold', () => {
  it('counts five minutes down to zero', () => {
    expect(holdSecondsLeft(0, 0)).toBe(HOLD_SECONDS);
    expect(holdSecondsLeft(0, 55_500)).toBe(245);
    expect(holdSecondsLeft(0, 400_000)).toBe(0);
    expect(holdClock(245)).toBe('4:05');
  });

  it('turns Reserve off once the hold has expired, or while sending', () => {
    const ready = { detailsValid: true, holdStartedAt: 0, secondsLeft: 12, submitting: false };
    expect(canReserve(ready)).toBe(true);
    expect(canReserve({ ...ready, secondsLeft: 0 })).toBe(false);
    expect(canReserve({ ...ready, submitting: true })).toBe(false);
    expect(canReserve({ ...ready, holdStartedAt: null })).toBe(false);
    expect(canReserve({ ...ready, detailsValid: false })).toBe(false);
  });
});

const schedule: ReservationSchedule = {
  reservationScheduleId: 1,
  scheduleType: 'floorplan',
  xAxis: [],
  yAxis: [],
  formFields: [{ id: 'customer' }, { id: 'phone' }, { id: 'note' }],
  reservationName: 'Ground Floor',
};

const context = (): SubmitContext => ({
  siteHash: 'ya4q+KIO',
  token: null,
  merchantId: '20.348.1' as MerchantId,
  restaurantName: 'Antalya Kebab Luqa',
  now: new Date('2026-12-11T10:00:00Z'),
  table: { id: 't1', seats: 12, zone: 'Main', label: 'Table 4223' },
  input: {
    scheduleId: 1,
    schedule,
    fields: formFieldsFor(schedule.formFields),
    values: { customer: 'Sam Borg', phone: '+35679123456', customer_email: 'sam@example.com', note: '' },
    account: null,
    hideContactInputs: false,
    date: '2026-12-11',
    time: '7:00 PM',
    guests: 2,
    occasion: '',
    storeOutletId: '1&&_abc',
    outletName: 'Main Outlet',
    durationMinutes: 60,
  },
});

describe('sending the reservation', () => {
  it('waits for the restaurant when the answer is Pending', async () => {
    const create = jest.fn().mockResolvedValue({ success: true, data: { reservationId: 41, bookings: [{ status: 'Pending' }] } });
    const outcome = await submitReservation(context(), create);
    expect(create.mock.calls[0][0]).toBe('ya4q+KIO');
    expect(outcome).toMatchObject({
      kind: 'pending',
      pending: { id: '41', siteHash: 'ya4q+KIO', outletId: '1&&_abc', scheduleId: 1, scheduleType: 'floorplan', table: { label: 'Table 4223' } },
    });
    expect(retriesAvailability(outcome.kind)).toBe(false);
  });

  it('shows the confirmed screen straight away when already confirmed', async () => {
    const create = jest.fn().mockResolvedValue({ success: true, data: { bookings: [{ id: 'r9', status: 'Confirmed', tableName: 'T4' }] } });
    expect(await submitReservation(context(), create)).toMatchObject({ kind: 'confirmed', result: { id: 'r9', table: { label: 'T4' } } });
  });

  it('turns success:false, a missing id or a network failure into an error that rechecks availability', async () => {
    const failed = await submitReservation(context(), jest.fn().mockResolvedValue({ success: false, message: 'Slot taken' }));
    expect(failed).toEqual({ kind: 'error', message: 'Slot taken' });
    const noId = await submitReservation(context(), jest.fn().mockResolvedValue({ success: true, data: {} }));
    expect(noId).toEqual({ kind: 'error', message: 'Reservation was created but no id was returned.' });
    const offline = await submitReservation(context(), jest.fn().mockRejectedValue(new Error('Network request failed')));
    expect(offline).toEqual({ kind: 'error', message: 'Network request failed' });
    expect(retriesAvailability('error')).toBe(true);
    expect(retriesAvailability('rejected')).toBe(true);
  });
});

describe('the tracking steps', () => {
  const labels = { sent: 'Request sent', confirms: 'Main Outlet confirms', reserved: 'Table reserved' };

  it('waits on the restaurant once the request is sent', () => {
    expect(reservationSteps('waiting', labels).map(step => [step.label, step.state, step.icon])).toEqual([
      ['Request sent', 'done', 'check'],
      ['Main Outlet confirms', 'current', 'store'],
      ['Table reserved', 'todo', 'calendar'],
    ]);
  });

  it('is done throughout once confirmed', () => {
    expect(reservationSteps('confirmed', labels).map(step => step.state)).toEqual(['done', 'done', 'done']);
  });
});
