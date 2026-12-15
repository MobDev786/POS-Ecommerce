import type { HubConnection } from '@microsoft/signalr';

import { HUB_RETRY_DELAYS_MS } from '../src/services/hubRetry';
import { ORDER_PLACED_SETTLE_MS, ordersFeed } from '../src/services/ordersFeed';
import { createSharedHub } from '../src/services/sharedHub';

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

function feed(knownStores: string[] = []) {
  const hubs: FakeHub[] = [];
  const connect = (url: string) => {
    const hub = new FakeHub(url);
    hubs.push(hub);
    return hub as unknown as HubConnection;
  };
  const calls = { placed: 0, tracking: 0, reload: 0 };
  const stop = ordersFeed.start(
    {
      knownStores: () => knownStores,
      onPlaced: () => (calls.placed += 1),
      onTracking: () => (calls.tracking += 1),
      onReconnected: () => (calls.reload += 1),
    },
    { connect, tracking: createSharedHub('https://example.test/hubs/orders', connect) },
  );
  // hubs[0]: orders API (OrderPlaced); hubs[1]: main API (OrderTrackingUpdated)
  const placed = (payload: unknown) => hubs[0].handlers.get('OrderPlaced')?.(payload);
  return { hubs, calls, stop, placed };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('ordersFeed', () => {
  it('does not reload on the first connect: the list is loading anyway', async () => {
    const { calls } = feed();
    await flush();
    expect(calls.reload).toBe(0);
  });

  it('reloads My orders after either hub reconnects, since missed events are not replayed', async () => {
    const { hubs, calls } = feed();
    await flush();
    hubs[0].reconnectedHandler?.();
    hubs[1].reconnectedHandler?.();
    expect(calls.reload).toBe(2);
  });

  it('starts a hub again after automatic reconnect gave up, then reloads', async () => {
    const { hubs, calls } = feed();
    await flush();
    hubs[1].closeHandler?.();
    jest.advanceTimersByTime(HUB_RETRY_DELAYS_MS[0]);
    await flush();
    expect(calls.reload).toBe(1);
  });

  it('disconnects both hubs when stopped', async () => {
    const { hubs, stop } = feed();
    await flush();
    stop();
    expect(hubs.every(hub => hub.stopped)).toBe(true);
  });

  describe('OrderPlaced (sent to everyone, for every store)', () => {
    it('reloads for an order at a store the customer has ordered from', async () => {
      const { calls, placed } = feed(['abc+def']);
      await flush();
      placed({ salesOrderId: 7, siteHash: 'abc def' });
      jest.advanceTimersByTime(ORDER_PLACED_SETTLE_MS);
      expect(calls.placed).toBe(1);
    });

    it('ignores an order at a store the customer has never ordered from', async () => {
      const { calls, placed } = feed(['abc+def']);
      await flush();
      placed({ salesOrderId: 7, siteHash: 'other' });
      jest.advanceTimersByTime(ORDER_PLACED_SETTLE_MS);
      expect(calls.placed).toBe(0);
    });

    it('reloads when the event names no store, or the customer has no orders yet, as the web does', async () => {
      const named = feed([]);
      const unnamed = feed(['abc']);
      await flush();
      named.placed({ salesOrderId: 7, siteHash: 'other' });
      unnamed.placed({ salesOrderId: 8 });
      jest.advanceTimersByTime(ORDER_PLACED_SETTLE_MS);
      expect(named.calls.placed).toBe(1);
      expect(unnamed.calls.placed).toBe(1);
    });

    it('reloads once for a burst of orders', async () => {
      const { calls, placed } = feed(['abc']);
      await flush();
      placed({ siteHash: 'abc' });
      jest.advanceTimersByTime(ORDER_PLACED_SETTLE_MS - 1);
      placed({ siteHash: 'abc' });
      placed({ siteHash: 'abc' });
      expect(calls.placed).toBe(0);
      jest.advanceTimersByTime(ORDER_PLACED_SETTLE_MS);
      expect(calls.placed).toBe(1);
    });

    it('does not reload after the feed was stopped', async () => {
      const { calls, placed, stop } = feed(['abc']);
      await flush();
      placed({ siteHash: 'abc' });
      stop();
      jest.advanceTimersByTime(ORDER_PLACED_SETTLE_MS);
      expect(calls.placed).toBe(0);
    });
  });
});
