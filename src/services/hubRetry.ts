import type { HubConnection } from '@microsoft/signalr';

/**
 * How long to wait before starting a hub connection again: after a failed
 * start, or after automatic reconnect has given up. The last delay repeats.
 */
export const HUB_RETRY_DELAYS_MS = [5_000, 15_000, 30_000] as const;

export type KeepConnectedOptions = {
  /**
   * Connected. `first` is the first connect; any later one (automatic
   * reconnect, or a restart after it gave up) may have missed events, since
   * the hubs do not replay them: reload then.
   */
  onConnected: (first: boolean) => void;
  /** The connection failed to start, or closed for good. */
  onDown?: () => void;
};

/**
 * Starts a hub connection and keeps it up until stopped: retries a failed
 * start, and starts it again when automatic reconnect gives up.
 */
export function keepConnected(connection: HubConnection, { onConnected, onDown }: KeepConnectedOptions) {
  let stopped = false;
  let connectedOnce = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const connected = () => {
    if (stopped) {
      return;
    }
    attempt = 0;
    const first = !connectedOnce;
    connectedOnce = true;
    onConnected(first);
  };

  const retryLater = () => {
    if (stopped) {
      return;
    }
    onDown?.();
    const delay = HUB_RETRY_DELAYS_MS[Math.min(attempt, HUB_RETRY_DELAYS_MS.length - 1)];
    attempt += 1;
    timer = setTimeout(start, delay);
  };

  function start() {
    timer = null;
    if (stopped) {
      return;
    }
    connection.start().then(connected, error => {
      if (__DEV__) {
        console.warn('[hub] could not connect', String(error));
      }
      retryLater();
    });
  }

  connection.onreconnected(connected);
  // Automatic reconnect gave up (or we stopped it, which retryLater ignores).
  connection.onclose(retryLater);
  start();

  return {
    stop() {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      connection.stop().catch(() => undefined);
    },
  };
}
