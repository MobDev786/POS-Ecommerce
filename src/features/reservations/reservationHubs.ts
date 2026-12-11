import { HttpTransportType, HubConnectionBuilder, type HubConnection } from '@microsoft/signalr';

import { env } from '../../config/env';
import { readHubStatus, type ReservationAnswer } from './reservationRules';

/**
 * The restaurant's answer to a reservation, from the same two hubs the web
 * listens to: ReservationStatus on the order API's hub and
 * ReservationStatusUpdated on the tracking API's hub. Both only offer long
 * polling and Server-Sent Events, and React Native has no EventSource, so the
 * connections pin long polling.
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

const defaultFactory: ConnectionFactory = url =>
  new HubConnectionBuilder().withUrl(url, { transport: HttpTransportType.LongPolling }).withAutomaticReconnect().build();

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

  hubs.tracking.onreconnected(() => {
    setFailed('tracking', false);
    handlers.onConnected();
  });
  (Object.keys(hubs) as HubName[]).forEach(hub => {
    hubs[hub].onclose(() => setFailed(hub, true));
    hubs[hub]
      .start()
      .then(() => {
        setFailed(hub, false);
        if (hub === 'tracking' && !stopped) {
          handlers.onConnected();
        }
      })
      .catch(error => {
        if (__DEV__) {
          console.warn(`[reservationHubs] ${hub} could not connect`, String(error));
        }
        setFailed(hub, true);
      });
  });

  return () => {
    stopped = true;
    hubs.reservations.stop().catch(() => undefined);
    hubs.tracking.stop().catch(() => undefined);
  };
}
