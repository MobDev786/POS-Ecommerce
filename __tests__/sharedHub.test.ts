import type { HubConnection } from '@microsoft/signalr';

import { HUB_RETRY_DELAYS_MS } from '../src/services/hubRetry';
import { createSharedHub } from '../src/services/sharedHub';

class FakeHub {
  handlers = new Map<string, ((payload: unknown) => void)[]>();
  closeHandler: (() => void) | null = null;
  reconnectedHandler: (() => void) | null = null;
  stopped = false;
  on(event: string, handler: (payload: unknown) => void) {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), handler]);
  }
  emit(event: string, payload: unknown) {
    (this.handlers.get(event) ?? []).forEach(handler => handler(payload));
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

function setup() {
  const built: FakeHub[] = [];
  const hub = createSharedHub('https://example.test/hubs/orders', () => {
    const fake = new FakeHub();
    built.push(fake);
    return fake as unknown as HubConnection;
  });
  return { hub, built };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('createSharedHub', () => {
  it('opens one connection for everyone using the hub, and gives each the events it listens to', async () => {
    const { hub, built } = setup();
    const accepted: unknown[] = [];
    const tracking: unknown[] = [];
    hub.use({ events: { OrderAccepted: payload => accepted.push(payload) } });
    hub.use({ events: { OrderTrackingUpdated: payload => tracking.push(payload) } });
    await flush();

    expect(built).toHaveLength(1);
    built[0].emit('OrderAccepted', { a: 1 });
    built[0].emit('OrderTrackingUpdated', { t: 1 });
    expect(accepted).toEqual([{ a: 1 }]);
    expect(tracking).toEqual([{ t: 1 }]);
  });

  it('tells someone who joins an open connection that it is connected, as their first connect', async () => {
    const { hub } = setup();
    hub.use({ events: {} });
    await flush();
    const late: boolean[] = [];
    hub.use({ events: {}, onConnected: first => late.push(first) });
    await flush();
    expect(late).toEqual([true]);
  });

  it('reports a reconnect to everyone as a later connect, and a drop as down', async () => {
    const { hub, built } = setup();
    const a: string[] = [];
    const b: string[] = [];
    const track = (log: string[]) => ({
      events: {},
      onConnected: (first: boolean) => log.push(first ? 'connected' : 'reconnected'),
      onDown: () => log.push('down'),
    });
    hub.use(track(a));
    hub.use(track(b));
    await flush();

    built[0].closeHandler?.();
    jest.advanceTimersByTime(HUB_RETRY_DELAYS_MS[0]);
    await flush();
    expect(a).toEqual(['connected', 'down', 'reconnected']);
    expect(b).toEqual(['connected', 'down', 'reconnected']);
  });

  it('keeps the connection while anyone still uses it, and closes it when the last one leaves', async () => {
    const { hub, built } = setup();
    const leaveA = hub.use({ events: {} });
    const leaveB = hub.use({ events: {} });
    await flush();

    leaveA();
    expect(built[0].stopped).toBe(false);
    leaveB();
    expect(built[0].stopped).toBe(true);
  });

  it('stops giving events to someone who has left', async () => {
    const { hub, built } = setup();
    const seen: unknown[] = [];
    const leave = hub.use({ events: { OrderAccepted: payload => seen.push(payload) } });
    hub.use({ events: {} });
    await flush();
    leave();
    built[0].emit('OrderAccepted', { a: 1 });
    expect(seen).toEqual([]);
  });

  it('opens a fresh connection for the next user after the last one left', async () => {
    const { hub, built } = setup();
    hub.use({ events: {} })();
    const seen: unknown[] = [];
    hub.use({ events: { OrderAccepted: payload => seen.push(payload) } });
    await flush();

    expect(built).toHaveLength(2);
    built[1].emit('OrderAccepted', { a: 2 });
    expect(seen).toEqual([{ a: 2 }]);
  });
});
