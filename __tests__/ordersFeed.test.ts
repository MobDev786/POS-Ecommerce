import type { HubConnection } from '@microsoft/signalr';

import { HUB_RETRY_DELAYS_MS } from '../src/services/hubRetry';
import { ordersFeed } from '../src/services/ordersFeed';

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

function feed() {
  const hubs: FakeHub[] = [];
  const calls = { placed: 0, tracking: 0, reload: 0 };
  const stop = ordersFeed.start(
    {
      onPlaced: () => (calls.placed += 1),
      onTracking: () => (calls.tracking += 1),
      onReconnected: () => (calls.reload += 1),
    },
    url => {
      const hub = new FakeHub(url);
      hubs.push(hub);
      return hub as unknown as HubConnection;
    },
  );
  return { hubs, calls, stop };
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
});
