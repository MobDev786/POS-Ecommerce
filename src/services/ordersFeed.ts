import type { HubConnection } from '@microsoft/signalr';

import { env } from '../config/env';
import { normaliseSiteHash } from '../features/checkout/hubEvents';
import { parseTrackingUpdated, type TrackingUpdate } from '../features/orders/trackingUpdates';
import { buildHub } from './hubConnection';
import { keepConnected } from './hubRetry';
import { trackingHub, type HubUser } from './sharedHub';

/**
 * My orders' live updates, from the same two hubs the web listens to:
 * OrderPlaced on the orders API's hub (reload the list) and
 * OrderTrackingUpdated on the main API's hub (one order's or item's status).
 * Held only while My orders is open. The main API's hub is the connection
 * checkout already uses (services/sharedHub), not a second one.
 *
 * Listening places nothing, so it connects in development builds too.
 */

const PLACED_HUB_URL = env.api.ordersHubUrl;

/** OrderPlaced arrives in bursts; reload once they have settled for this long (as the web). */
export const ORDER_PLACED_SETTLE_MS = 400;

type Handlers = {
  /** The stores of the orders on screen, read on every OrderPlaced. */
  knownStores: () => readonly string[];
  onPlaced: () => void;
  /** Kitchen updates; app-wide ones are handled by KitchenUpdates, so screens leave this out. */
  onTracking?: (update: TrackingUpdate) => void;
  /**
   * A hub came back after a drop (automatic reconnect, or a restart after it
   * gave up). The hubs do not replay what was missed: reload My orders.
   */
  onReconnected: () => void;
};

/** What builds a connection; tests pass a fake. */
export type FeedConnectionFactory = (url: string) => HubConnection;

type FeedDeps = {
  connect?: FeedConnectionFactory;
  tracking?: { use(user: HubUser): () => void };
};

/**
 * OrderPlaced goes to everyone, for every store. As the web: ignore it when
 * it names a store none of the customer's orders are from. An event without
 * a store, or a customer with no orders yet, still reloads.
 */
function concernsCustomer(raw: unknown, knownStores: readonly string[]): boolean {
  const message = (raw ?? {}) as Record<string, unknown>;
  const siteHash = message.siteHash ?? message.SiteHash;
  if (!siteHash || knownStores.length === 0) {
    return true;
  }
  const site = normaliseSiteHash(String(siteHash));
  return knownStores.some(known => normaliseSiteHash(known) === site);
}

export const ordersFeed = {
  /** Connects both hubs and keeps them up; returns the function that disconnects them. */
  start(handlers: Handlers, { connect = buildHub, tracking = trackingHub }: FeedDeps = {}): () => void {
    let settle: ReturnType<typeof setTimeout> | null = null;

    const placed = connect(PLACED_HUB_URL);
    placed.on('OrderPlaced', raw => {
      if (!concernsCustomer(raw, handlers.knownStores())) {
        return;
      }
      if (settle) {
        clearTimeout(settle);
      }
      settle = setTimeout(() => {
        settle = null;
        handlers.onPlaced();
      }, ORDER_PLACED_SETTLE_MS);
    });

    // The first connect needs no reload (the list is loading anyway); any later one does.
    const reloadAfterDrop = (first: boolean) => {
      if (!first) {
        handlers.onReconnected();
      }
    };
    const keptPlaced = keepConnected(placed, { onConnected: reloadAfterDrop });
    const leaveTracking = tracking.use({
      events: {
        OrderTrackingUpdated: raw => {
          const update = parseTrackingUpdated(raw);
          if (update) {
            handlers.onTracking?.(update);
          }
        },
      },
      onConnected: reloadAfterDrop,
    });

    return () => {
      if (settle) {
        clearTimeout(settle);
        settle = null;
      }
      keptPlaced.stop();
      leaveTracking();
    };
  },
};
