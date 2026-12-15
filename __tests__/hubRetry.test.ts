import type { HubConnection } from '@microsoft/signalr';

import { HUB_RETRY_DELAYS_MS, keepConnected } from '../src/services/hubRetry';

/** A connection the test drives: start() resolves or rejects as told. */
class FakeConnection {
  starts = 0;
  stopped = false;
  results: ('ok' | 'fail')[] = [];
  closeHandler: (() => void) | null = null;
  reconnectedHandler: (() => void) | null = null;
  start() {
    this.starts += 1;
    return (this.results.shift() ?? 'ok') === 'ok' ? Promise.resolve() : Promise.reject(new Error('down'));
  }
  stop() {
    this.stopped = true;
    this.closeHandler?.();
    return Promise.resolve();
  }
  onclose(handler: () => void) {
    this.closeHandler = handler;
  }
  onreconnected(handler: () => void) {
    this.reconnectedHandler = handler;
  }
}

const flush = () => Promise.resolve().then(() => undefined);

function run(results: ('ok' | 'fail')[] = []) {
  const connection = new FakeConnection();
  connection.results = results;
  const events: string[] = [];
  const kept = keepConnected(connection as unknown as HubConnection, {
    onConnected: first => events.push(first ? 'connected' : 'reconnected'),
    onDown: () => events.push('down'),
  });
  return { connection, events, kept };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('keepConnected', () => {
  it('reports the first connect as the first', async () => {
    const { events } = run();
    await flush();
    expect(events).toEqual(['connected']);
  });

  it('reports an automatic reconnect, so missed events can be reloaded', async () => {
    const { connection, events } = run();
    await flush();
    connection.reconnectedHandler?.();
    expect(events).toEqual(['connected', 'reconnected']);
  });

  it('starts again after automatic reconnect gave up, and reports it', async () => {
    const { connection, events } = run();
    await flush();
    connection.closeHandler?.();
    expect(events).toEqual(['connected', 'down']);
    jest.advanceTimersByTime(HUB_RETRY_DELAYS_MS[0]);
    await flush();
    expect(connection.starts).toBe(2);
    expect(events).toEqual(['connected', 'down', 'reconnected']);
  });

  it('keeps retrying a failed start, waiting longer each time up to the last delay', async () => {
    const { connection, events } = run(['fail', 'fail', 'fail', 'fail', 'ok']);
    await flush();
    expect(events).toEqual(['down']);
    for (const delay of [...HUB_RETRY_DELAYS_MS, HUB_RETRY_DELAYS_MS[HUB_RETRY_DELAYS_MS.length - 1]]) {
      jest.advanceTimersByTime(delay);
      await flush();
    }
    expect(connection.starts).toBe(5);
    expect(events[events.length - 1]).toBe('connected');
  });

  it('stops for good when stopped: no retry, no report', async () => {
    const { connection, events, kept } = run(['fail']);
    await flush();
    kept.stop();
    jest.advanceTimersByTime(60_000);
    await flush();
    expect(connection.starts).toBe(1);
    expect(connection.stopped).toBe(true);
    expect(events).toEqual(['down']);
  });
});
