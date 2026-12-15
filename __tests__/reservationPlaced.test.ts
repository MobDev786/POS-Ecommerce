import type { HubConnection } from '@microsoft/signalr';

import { HUB_RETRY_DELAYS_MS } from '../src/services/hubRetry';
import { BOOKINGS_SETTLE_MS, RESERVATION_HUB_URL, watchBookings } from '../src/features/reservations/reservationHubs';

class FakeHub {
  handlers = new Map<string, (payload: unknown) => void>();
  closeHandler: (() => void) | null = null;
  reconnectedHandler: (() => void) | null = null;
  stopped = false;
  constructor(public url: string) {}
  on(event: string, handler: (payload: unknown) => void) {
    this.handlers.set(event, handler);
  }
  onclose(handler: () => void) {
    this.closeHandler = handler;
  }
  onreconnected(handler: () => void) {
    this.reconnectedHandler = handler;
  }
  start() {
    return Promise.resolve();
  }
  stop() {
    this.stopped = true;
    return Promise.resolve();
  }
}

const flush = () => Promise.resolve().then(() => undefined);

function watch(siteHash = 'abc+def') {
  const hubs: FakeHub[] = [];
  const onChanged = jest.fn();
  const stop = watchBookings({ siteHash, onChanged }, url => {
    const hub = new FakeHub(url);
    hubs.push(hub);
    return hub as unknown as HubConnection;
  });
  const placed = (payload: unknown) => hubs[0].handlers.get('ReservationPlaced')?.(payload);
  return { hubs, onChanged, stop, placed };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('watchBookings (ReservationPlaced, on the Book table screen)', () => {
  it("listens on the orders API's reservations hub", () => {
    const { hubs, stop } = watch();
    expect(hubs.map(hub => hub.url)).toEqual([RESERVATION_HUB_URL]);
    stop();
  });

  it("asks for the week's bookings again when someone books at this restaurant", async () => {
    const { onChanged, placed, stop } = watch('abc+def');
    await flush();
    placed({ siteHash: 'abc def', reservationId: 9 });
    jest.advanceTimersByTime(BOOKINGS_SETTLE_MS);
    expect(onChanged).toHaveBeenCalledTimes(1);
    stop();
  });

  it('ignores bookings at other restaurants, and events that name none', async () => {
    const { onChanged, placed, stop } = watch('abc');
    await flush();
    placed({ siteHash: 'other', reservationId: 9 });
    placed({ reservationId: 10 });
    placed(null);
    jest.advanceTimersByTime(BOOKINGS_SETTLE_MS);
    expect(onChanged).not.toHaveBeenCalled();
    stop();
  });

  it('asks once for a burst of bookings', async () => {
    const { onChanged, placed, stop } = watch('abc');
    await flush();
    placed({ siteHash: 'abc' });
    placed({ siteHash: 'abc' });
    placed({ siteHash: 'abc' });
    jest.advanceTimersByTime(BOOKINGS_SETTLE_MS);
    expect(onChanged).toHaveBeenCalledTimes(1);
    stop();
  });

  it('asks again after a reconnect, since bookings made meanwhile were not replayed', async () => {
    const { hubs, onChanged, stop } = watch();
    await flush();
    expect(onChanged).not.toHaveBeenCalled();
    hubs[0].closeHandler?.();
    jest.advanceTimersByTime(HUB_RETRY_DELAYS_MS[0]);
    await flush();
    jest.advanceTimersByTime(BOOKINGS_SETTLE_MS);
    expect(onChanged).toHaveBeenCalledTimes(1);
    stop();
  });

  it('disconnects, and asks nothing more, once stopped', async () => {
    const { hubs, onChanged, placed, stop } = watch('abc');
    await flush();
    placed({ siteHash: 'abc' });
    stop();
    jest.advanceTimersByTime(BOOKINGS_SETTLE_MS);
    expect(hubs[0].stopped).toBe(true);
    expect(onChanged).not.toHaveBeenCalled();
  });
});
