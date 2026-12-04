import { HttpTransportType, HubConnectionBuilder, type HubConnection } from '@microsoft/signalr';

import { parseTrackingUpdated, type TrackingUpdate } from '../features/orders/trackingUpdates';

/**
 * My orders' live updates, from the same two hubs the web listens to:
 * OrderPlaced on the orderapi hub (reload the list) and OrderTrackingUpdated
 * on the api hub (one order's or item's status). Held only while My orders
 * is open, and separate from checkout's own connection (services/orderHub).
 *
 * Listening places nothing, so it connects in development builds too.
 */

const PLACED_HUB_URL = 'https://orderapi.dakarpos.com/hubs/orders';
const TRACKING_HUB_URL = 'https://api.dakarpos.com/hubs/orders';

type Handlers = {
  onPlaced: () => void;
  onTracking: (update: TrackingUpdate) => void;
};

// The hubs offer Server-Sent Events and long polling, no WebSockets, and
// React Native has no EventSource: long polling is the one that works.
const build = (url: string) =>
  new HubConnectionBuilder().withUrl(url, { transport: HttpTransportType.LongPolling }).withAutomaticReconnect().build();

const startQuietly = (connection: HubConnection) =>
  connection.start().catch(error => {
    // Without the hub the list still loads; it just doesn't update live.
    if (__DEV__) {
      console.warn('[ordersFeed] could not connect', String(error));
    }
  });

export const ordersFeed = {
  /** Connects both hubs; returns the function that disconnects them. */
  start(handlers: Handlers): () => void {
    const placed = build(PLACED_HUB_URL);
    const tracking = build(TRACKING_HUB_URL);

    placed.on('OrderPlaced', () => handlers.onPlaced());
    tracking.on('OrderTrackingUpdated', raw => {
      const update = parseTrackingUpdated(raw);
      if (update) {
        handlers.onTracking(update);
      }
    });

    startQuietly(placed);
    startQuietly(tracking);

    return () => {
      placed.stop().catch(() => undefined);
      tracking.stop().catch(() => undefined);
    };
  },
};
