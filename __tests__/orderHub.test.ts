import type { HubUser } from '../src/services/sharedHub';
import { createOrderHub } from '../src/services/orderHub';

/** A shared hub the test drives by hand. */
function fakeShared() {
  const users = new Set<HubUser>();
  return {
    users,
    use(user: HubUser) {
      users.add(user);
      return () => {
        users.delete(user);
      };
    },
    connect(first: boolean) {
      users.forEach(user => user.onConnected?.(first));
    },
    emit(event: string, payload: unknown) {
      users.forEach(user => user.events[event]?.(payload));
    },
  };
}

const flush = () => Promise.resolve().then(() => undefined);

describe('orderHub (live)', () => {
  it('connects once the shared connection is up', async () => {
    const shared = fakeShared();
    const hub = createOrderHub(shared, true);
    let done = false;
    hub.connect().then(() => (done = true));
    await flush();
    expect(done).toBe(false);

    shared.connect(true);
    await flush();
    expect(done).toBe(true);
  });

  it("passes the restaurant's answer on to its subscribers", async () => {
    const shared = fakeShared();
    const hub = createOrderHub(shared, true);
    const events: unknown[] = [];
    hub.subscribe(event => events.push(event));
    hub.connect();
    shared.emit('OrderAccepted', { salesOrderId: 42, statusId: 6, siteHash: 'abc' });
    expect(events).toHaveLength(1);
  });

  it('reports a reconnect, so missed answers are caught up', async () => {
    const shared = fakeShared();
    const hub = createOrderHub(shared, true);
    const reconnected = jest.fn();
    hub.onReconnected(reconnected);
    hub.connect();
    shared.connect(true);
    expect(reconnected).not.toHaveBeenCalled();
    shared.connect(false);
    expect(reconnected).toHaveBeenCalledTimes(1);
  });

  it('stops using the shared connection when disconnected, and lets a waiting connect go', async () => {
    const shared = fakeShared();
    const hub = createOrderHub(shared, true);
    const waiting = hub.connect();
    expect(shared.users.size).toBe(1);
    hub.disconnect();
    expect(shared.users.size).toBe(0);
    await expect(waiting).rejects.toThrow();
  });

  it('uses the shared connection only once however often it is asked to connect', async () => {
    const shared = fakeShared();
    const hub = createOrderHub(shared, true);
    hub.connect();
    hub.connect();
    expect(shared.users.size).toBe(1);
  });
});

describe('orderHub (simulated)', () => {
  it('never opens a connection', async () => {
    const shared = fakeShared();
    const hub = createOrderHub(shared, false);
    await hub.connect();
    expect(shared.users.size).toBe(0);
  });
});
