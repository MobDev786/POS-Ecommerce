import { HttpTransportType, HubConnectionBuilder, HubConnectionState, type HubConnection } from '@microsoft/signalr';

import { env } from '../config/env';
import { parseOrderAccepted, STATUS_ACCEPTED, type HubEvent } from '../features/checkout/hubEvents';

/**
 * The restaurant's answer to a placed order arrives on the web's order hub as
 * OrderAccepted. One connection for the app, held here rather than by a
 * screen, so leaving the waiting screen doesn't drop it.
 *
 * With env.liveOrders off no real order exists, so the hub is simulated: each
 * order it is told about is answered with `simulatedStatus` after a few
 * seconds.
 */

const HUB_URL = 'https://api.dakarpos.com/hubs/orders';
const SIMULATED_DELAY_MS = 5000;

type Listener = (event: HubEvent) => void;

const listeners = new Set<Listener>();
const reconnectListeners = new Set<() => void>();
const closeListeners = new Set<() => void>();
let connection: HubConnection | null = null;
let starting: Promise<void> | null = null;
const simulated = new Map<string, ReturnType<typeof setTimeout>>();

const emit = (event: HubEvent) => listeners.forEach(listener => listener(event));

export const orderHub = {
  /** Development only: what the simulated restaurant answers (6 accept, 11 reject). */
  simulatedStatus: STATUS_ACCEPTED,

  /** Resolves once connected; safe to call again. Rejects if it can't connect. */
  connect(): Promise<void> {
    if (!env.liveOrders) {
      return Promise.resolve();
    }
    if (connection?.state === HubConnectionState.Connected) {
      return Promise.resolve();
    }
    if (starting) {
      return starting;
    }
    if (!connection) {
      // The hub offers Server-Sent Events and long polling, no WebSockets, and
      // React Native has no EventSource: long polling is the one that works.
      connection = new HubConnectionBuilder()
        .withUrl(HUB_URL, { transport: HttpTransportType.LongPolling })
        .withAutomaticReconnect()
        .build();
      // Back after a drop: answers sent meanwhile were missed (see catch-up).
      connection.onreconnected(() => reconnectListeners.forEach(listener => listener()));
      // Automatic reconnect gave up: forget this connection so the next
      // connect() builds a fresh one. A connection we stopped ourselves is
      // already forgotten and says nothing.
      const built = connection;
      built.onclose(() => {
        if (connection !== built) {
          return;
        }
        connection = null;
        closeListeners.forEach(listener => listener());
      });
      connection.on('OrderAccepted', raw => {
        const event = parseOrderAccepted(raw);
        if (event) {
          emit(event);
        }
      });
    }
    const current = connection;
    starting = (current.state === HubConnectionState.Disconnected ? current.start() : Promise.resolve()).finally(
      () => {
        starting = null;
      },
    );
    return starting;
  },

  disconnect() {
    simulated.forEach(timer => clearTimeout(timer));
    simulated.clear();
    const current = connection;
    connection = null;
    current?.stop().catch(() => undefined);
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  onReconnected(listener: () => void): () => void {
    reconnectListeners.add(listener);
    return () => {
      reconnectListeners.delete(listener);
    };
  },

  onClosed(listener: () => void): () => void {
    closeListeners.add(listener);
    return () => {
      closeListeners.delete(listener);
    };
  },

  /** An order now waiting for the restaurant. Only the simulation acts on it. */
  watch(order: { orderId: number; siteHash: string }) {
    if (env.liveOrders) {
      return;
    }
    const key = `${order.siteHash}#${order.orderId}`;
    if (simulated.has(key)) {
      return;
    }
    simulated.set(
      key,
      setTimeout(() => {
        simulated.delete(key);
        emit({ orderId: order.orderId, statusId: orderHub.simulatedStatus, siteHash: order.siteHash.replace(/ /g, '+') });
      }, SIMULATED_DELAY_MS),
    );
  },
};
