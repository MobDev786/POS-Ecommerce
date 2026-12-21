import { env } from '../config/env';
import { parseOrderAccepted, STATUS_ACCEPTED, type HubEvent } from '../features/checkout/hubEvents';
import { trackingHub, type HubUser } from './sharedHub';

/**
 * The restaurant's answer to a placed order arrives on the main API's order
 * hub as OrderAccepted. Held here for the whole app rather than by a screen,
 * so leaving the waiting screen doesn't drop it, and over the connection My
 * orders shares (services/sharedHub). That connection is kept up on its own:
 * a failed start or a long drop is retried until disconnect().
 *
 * With env.liveOrders off no real order exists, so the hub is simulated: each
 * order it is told about is answered with `simulatedStatus` after a few
 * seconds.
 */

const SIMULATED_DELAY_MS = 5000;

type Listener = (event: HubEvent) => void;

/** What orderHub needs from the shared connection; tests pass a fake. */
export type SharedHubLike = { use(user: HubUser): () => void };

export function createOrderHub(shared: SharedHubLike, live: boolean) {
  const listeners = new Set<Listener>();
  const reconnectListeners = new Set<() => void>();
  const closeListeners = new Set<() => void>();
  const simulated = new Map<string, ReturnType<typeof setTimeout>>();
  let release: (() => void) | null = null;
  let connected = false;
  const waiting: { resolve: () => void; reject: (error: Error) => void }[] = [];

  const emit = (event: HubEvent) => listeners.forEach(listener => listener(event));

  const hub = {
    /** Development only: what the simulated restaurant answers (6 accept, 11 reject). */
    simulatedStatus: STATUS_ACCEPTED,

    /**
     * Resolves once connected; safe to call again. While it can't connect it
     * keeps trying; disconnect() lets a waiting call go with an error.
     */
    connect(): Promise<void> {
      if (!live || (release && connected)) {
        return Promise.resolve();
      }
      const ready = new Promise<void>((resolve, reject) => waiting.push({ resolve, reject }));
      if (!release) {
        release = shared.use({
          events: {
            OrderAccepted: raw => {
              const event = parseOrderAccepted(raw);
              if (event) {
                emit(event);
              }
            },
          },
          onConnected: first => {
            connected = true;
            waiting.splice(0).forEach(call => call.resolve());
            // Back after a drop: answers sent meanwhile were missed (see catch-up).
            if (!first) {
              reconnectListeners.forEach(listener => listener());
            }
          },
          onDown: () => {
            connected = false;
          },
        });
      }
      return ready;
    },

    disconnect() {
      simulated.forEach(timer => clearTimeout(timer));
      simulated.clear();
      release?.();
      release = null;
      connected = false;
      waiting.splice(0).forEach(call => call.reject(new Error('Disconnected')));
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

    /**
     * The connection has ended for good. The shared connection starts itself
     * again instead (a reconnect is reported above), so this stays quiet; kept
     * because the order runner works with any hub that may give up.
     */
    onClosed(listener: () => void): () => void {
      closeListeners.add(listener);
      return () => {
        closeListeners.delete(listener);
      };
    },

    /** An order now waiting for the restaurant. Only the simulation acts on it. */
    watch(order: { orderId: number; siteHash: string; transitOrderId?: number }) {
      if (live) {
        return;
      }
      const key = `${order.siteHash}#${order.transitOrderId ? `T${order.transitOrderId}` : order.orderId}`;
      if (simulated.has(key)) {
        return;
      }
      simulated.set(
        key,
        setTimeout(() => {
          simulated.delete(key);
          const siteHash = order.siteHash.replace(/ /g, '+');
          // A transit order is answered as the POS answers one, without a sale here.
          emit(
            order.transitOrderId
              ? { orderId: 0, transitOrderId: order.transitOrderId, salesOrderID: null, statusId: hub.simulatedStatus, siteHash, receiptCode: '' }
              : { orderId: order.orderId, statusId: hub.simulatedStatus, siteHash },
          );
        }, SIMULATED_DELAY_MS),
      );
    },
  };
  return hub;
}

export const orderHub = createOrderHub(trackingHub, env.liveOrders);
