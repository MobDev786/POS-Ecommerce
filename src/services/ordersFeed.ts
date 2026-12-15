import { HttpTransportType, HubConnectionBuilder, type HubConnection } from '@microsoft/signalr';

import { env } from '../config/env';
import { parseTrackingUpdated, type TrackingUpdate } from '../features/orders/trackingUpdates';
import { keepConnected } from './hubRetry';

/**
 * My orders' live updates, from the same two hubs the web listens to:
 * OrderPlaced on the orderapi hub (reload the list) and OrderTrackingUpdated
 * on the api hub (one order's or item's status). Held only while My orders
 * is open, and separate from checkout's own connection (services/orderHub).
 *
 * Listening places nothing, so it connects in development builds too.
 */

const PLACED_HUB_URL = env.api.ordersHubUrl;
const TRACKING_HUB_URL = env.api.trackingHubUrl;

type Handlers = {
  onPlaced: () => void;
  onTracking: (update: TrackingUpdate) => void;
  /**
   * A hub came back after a drop (automatic reconnect, or a restart after it
   * gave up). The hubs do not replay what was missed: reload My orders.
   */
  onReconnected: () => void;
};

/** What builds a connection; tests pass a fake. */
export type FeedConnectionFactory = (url: string) => HubConnection;

// The hubs offer Server-Sent Events and long polling, no WebSockets, and
// React Native has no EventSource: long polling is the one that works.
const build: FeedConnectionFactory = url =>
  new HubConnectionBuilder().withUrl(url, { transport: HttpTransportType.LongPolling }).withAutomaticReconnect().build();

export const ordersFeed = {
  /** Connects both hubs and keeps them up; returns the function that disconnects them. */
  start(handlers: Handlers, connect: FeedConnectionFactory = build): () => void {
    const placed = connect(PLACED_HUB_URL);
    const tracking = connect(TRACKING_HUB_URL);

    placed.on('OrderPlaced', () => handlers.onPlaced());
    tracking.on('OrderTrackingUpdated', raw => {
      const update = parseTrackingUpdated(raw);
      if (update) {
        handlers.onTracking(update);
      }
    });

    // The first connect needs no reload (the list is loading anyway); any later one does.
    const keep = (connection: HubConnection) =>
      keepConnected(connection, {
        onConnected: first => {
          if (!first) {
            handlers.onReconnected();
          }
        },
      });
    const kept = [keep(placed), keep(tracking)];

    return () => kept.forEach(hub => hub.stop());
  },
};
