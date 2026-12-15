import type { HubConnection } from '@microsoft/signalr';

import { env } from '../config/env';
import { buildHub } from './hubConnection';
import { keepConnected } from './hubRetry';

export type HubUser = {
  /** The hub events this user wants, by name. */
  events: Record<string, (payload: unknown) => void>;
  /**
   * Connected. `first` is this user's first connect; any later one may have
   * missed events, since the hubs do not replay them.
   */
  onConnected?: (first: boolean) => void;
  /** The connection dropped or failed to start; it is being retried. */
  onDown?: () => void;
};

type Entry = { user: HubUser; connectedOnce: boolean };

/**
 * One connection to a hub, shared by everyone who uses it: opened for the
 * first user, kept up (see keepConnected) while any user remains, and closed
 * when the last one leaves.
 */
export function createSharedHub(url: string, build: (url: string) => HubConnection = buildHub) {
  const entries = new Set<Entry>();
  let connection: HubConnection | null = null;
  let kept: { stop(): void } | null = null;
  let up = false;
  const listening = new Set<string>();

  const listen = (event: string) => {
    if (!connection || listening.has(event)) {
      return;
    }
    listening.add(event);
    connection.on(event, payload => [...entries].forEach(entry => entry.user.events[event]?.(payload)));
  };

  const connected = (entry: Entry) => {
    const first = !entry.connectedOnce;
    entry.connectedOnce = true;
    entry.user.onConnected?.(first);
  };

  const open = () => {
    connection = build(url);
    listening.clear();
    up = false;
    kept = keepConnected(connection, {
      onConnected: () => {
        up = true;
        [...entries].forEach(connected);
      },
      onDown: () => {
        up = false;
        [...entries].forEach(entry => entry.user.onDown?.());
      },
    });
  };

  const close = () => {
    kept?.stop();
    kept = null;
    connection = null;
    up = false;
    listening.clear();
  };

  return {
    /** Starts using the hub; returns the function that stops. */
    use(user: HubUser): () => void {
      const entry: Entry = { user, connectedOnce: false };
      entries.add(entry);
      if (!connection) {
        open();
      } else if (up) {
        // Already connected: say so once use() has returned, as a fresh connect would.
        Promise.resolve().then(() => {
          if (entries.has(entry) && up && !entry.connectedOnce) {
            connected(entry);
          }
        });
      }
      Object.keys(user.events).forEach(listen);

      return () => {
        if (!entries.delete(entry)) {
          return;
        }
        if (entries.size === 0) {
          close();
        }
      };
    },
  };
}

/**
 * The main API's order hub: OrderAccepted for checkout (services/orderHub)
 * and OrderTrackingUpdated for My orders (services/ordersFeed), over one
 * connection rather than two.
 */
export const trackingHub = createSharedHub(env.api.trackingHubUrl);
