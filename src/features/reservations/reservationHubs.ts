import type { HubConnection } from '@microsoft/signalr';

import { env } from '../../config/env';
import { buildHub } from '../../services/hubConnection';
import { keepConnected } from '../../services/hubRetry';
import { isPlacedHere, readHubStatus, type ReservationAnswer } from './reservationRules';

/**
 * The restaurant's answer to a reservation, from the same two hubs the web
 * listens to: ReservationStatus on the order API's hub and
 * ReservationStatusUpdated on the tracking API's hub (see services/hubConnection
 * for how they connect). The order API's hub also says when anyone books, as
 * ReservationPlaced, which keeps Book table's availability current.
 */

const reservationsHubUrl = (ordersHubUrl: string) => ordersHubUrl.replace(/\/hubs\/[^/]*$/, '/hubs/reservations');

export const RESERVATION_HUB_URL = reservationsHubUrl(env.api.ordersHubUrl);
export const RESERVATION_TRACKING_HUB_URL = reservationsHubUrl(env.api.trackingHubUrl);

export type HubName = 'reservations' | 'tracking';

export type WatchHandlers = {
  siteHash: string;
  /** Read on every event, so a new id never needs a new connection. */
  pendingId: () => string | null;
  onAnswer: (answer: ReservationAnswer, hub: HubName) => void;
  /** The tracking hub connected or came back: time to catch up on missed answers. */
  onConnected: () => void;
  /** Whether live updates work: false once both hubs have failed. */
  onLiveChange: (live: boolean) => void;
};

/** What builds a connection; tests pass a fake. */
export type ConnectionFactory = (url: string) => HubConnection;

const defaultFactory: ConnectionFactory = buildHub;

/** ReservationPlaced can arrive in bursts; ask for bookings once they have settled this long. */
export const BOOKINGS_SETTLE_MS = 400;

/**
 * While Book table is open: calls `onChanged` when someone books at this
 * restaurant, so the week's bookings are asked for again and a slot just
 * taken shows as Booked. Also after a reconnect, since bookings made while
 * disconnected are not replayed. Returns the function that disconnects.
 */
export function watchBookings(
  { siteHash, onChanged }: { siteHash: string; onChanged: () => void },
  build: ConnectionFactory = defaultFactory,
): () => void {
  let settle: ReturnType<typeof setTimeout> | null = null;
  const changed = () => {
    if (settle) {
      clearTimeout(settle);
    }
    settle = setTimeout(() => {
      settle = null;
      onChanged();
    }, BOOKINGS_SETTLE_MS);
  };

  const hub = build(RESERVATION_HUB_URL);
  hub.on('ReservationPlaced', payload => {
    if (isPlacedHere(payload, siteHash)) {
      changed();
    }
  });
  const kept = keepConnected(hub, {
    onConnected: first => {
      if (!first) {
        changed();
      }
    },
  });

  return () => {
    if (settle) {
      clearTimeout(settle);
      settle = null;
    }
    kept.stop();
  };
}

/** Connects both hubs; returns the function that disconnects them. */
export function watchReservation(handlers: WatchHandlers, build: ConnectionFactory = defaultFactory): () => void {
  const hubs: Record<HubName, HubConnection> = {
    reservations: build(RESERVATION_HUB_URL),
    tracking: build(RESERVATION_TRACKING_HUB_URL),
  };
  const failed = new Set<HubName>();
  let stopped = false;

  const setFailed = (hub: HubName, isFailed: boolean) => {
    if (stopped) {
      return;
    }
    if (isFailed) {
      failed.add(hub);
    } else {
      failed.delete(hub);
    }
    handlers.onLiveChange(failed.size < 2);
  };

  const listen = (hub: HubName, event: string) =>
    hubs[hub].on(event, payload => {
      const reservationId = handlers.pendingId();
      if (!reservationId) {
        return;
      }
      const answer = readHubStatus(payload, hub, { siteHash: handlers.siteHash, reservationId });
      if (answer) {
        handlers.onAnswer(answer, hub);
      } else if (__DEV__) {
        console.log(`[reservationHubs] ${hub} ${event} ignored`, payload);
      }
    });
  listen('reservations', 'ReservationStatus');
  listen('tracking', 'ReservationStatusUpdated');

  // Both hubs are kept up: a failed start is retried, and a hub is started
  // again once automatic reconnect gives up. Each (re)connect marks it live;
  // the tracking hub's also catches up on answers missed meanwhile.
  const kept = (Object.keys(hubs) as HubName[]).map(hub =>
    keepConnected(hubs[hub], {
      onConnected: () => {
        setFailed(hub, false);
        if (hub === 'tracking' && !stopped) {
          handlers.onConnected();
        }
      },
      onDown: () => setFailed(hub, true),
    }),
  );

  return () => {
    stopped = true;
    kept.forEach(hub => hub.stop());
  };
}
