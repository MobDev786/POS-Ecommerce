import { STATUS_ACCEPTED, STATUS_REJECTED, type HubEvent } from '../checkout/hubEvents';
import { IN_PROGRESS } from './copy';
import { orderAdded, orderUpdated, ordersReplaced } from './ordersInProgressSlice';
import {
  applyStatus,
  findOrder,
  isOpen,
  missedRejections,
  nextAction,
  orderKey,
  pruneOrders,
  type LogEntry,
  type OrderInProgress,
} from './orderRules';

/**
 * Finishes every order in progress on its own, as the web's
 * OrdersInProgressProvider does: one listener for the whole app takes the
 * restaurant's answer (OrderAccepted) to the order it names, pays and posts
 * an accepted one, posts a rejected one, and never touches the basket.
 *
 * Everything it talks to comes in as `deps`, so the scenarios are tested
 * without a device, a hub or the backend.
 */

export type Toast = { key: string; type: 'info' | 'success' | 'error'; title: string; message: string };

export type RunnerHub = {
  connect(): Promise<void>;
  disconnect(): void;
  subscribe(listener: (event: HubEvent) => void): () => void;
  onReconnected(listener: () => void): () => void;
  /** The connection has ended for good (automatic reconnect gave up). */
  onClosed(listener: () => void): () => void;
  /** Development simulation only: an order now waiting for an answer. */
  watch(order: { orderId: number; siteHash: string }): void;
};

export type RunnerDeps = {
  getOrders(): OrderInProgress[];
  /** ordersInProgress actions only. */
  dispatch(action: { type: string; payload?: unknown }): unknown;
  /** AddSalesOrderPayments for this order's total, at its own store. */
  pay(order: OrderInProgress): Promise<void>;
  /** PostMainSaleStatus for this order, at its own store. */
  postStatus(order: OrderInProgress, statusId: number): Promise<void>;
  salesLogs(): Promise<LogEntry[]>;
  isSignedIn(): boolean;
  hub: RunnerHub;
  toast(toast: Toast): void;
  now(): number;
};

/** What Place order knows about a sale it just created. */
export type NewOrder = Omit<
  OrderInProgress,
  'key' | 'status' | 'statusId' | 'paymentDone' | 'statusDone' | 'error' | 'createdAt' | 'updatedAt'
>;

export type OrderRunner = ReturnType<typeof createOrderRunner>;

const messageOf = (error: unknown) => String((error as { message?: string } | null)?.message ?? '');

export function createOrderRunner(deps: RunnerDeps) {
  let placing = 0;
  let connected = false;
  let unsubscribe: (() => void) | null = null;
  /** Answers that arrived while Place order was still saving the order they name. */
  const early = new Map<string, number>();
  /** Orders being finished right now: one run per order. */
  const running = new Set<string>();

  const find = (key: string) => deps.getOrders().find(order => order.key === key);
  const update = (key: string, changes: Partial<OrderInProgress>) =>
    deps.dispatch(orderUpdated({ key, changes, now: deps.now() }));
  const names = (order: OrderInProgress) => ({
    no: order.receiptCode || String(order.orderId),
    store: order.storeName || IN_PROGRESS.theRestaurant,
  });
  const rejectedToast = (order: OrderInProgress) =>
    deps.toast({
      key: `order:${order.key}:rejected`,
      type: 'error',
      title: IN_PROGRESS.toast.rejectedTitle(names(order).no),
      message: IN_PROGRESS.toast.rejectedMessage(names(order).store),
    });

  /** Drops what is too old to keep, unanswered orders past 15 minutes among them; what is left. */
  function prune(): OrderInProgress[] {
    const orders = deps.getOrders();
    const kept = pruneOrders(orders, deps.now());
    if (kept.length !== orders.length) {
      deps.dispatch(ordersReplaced(kept));
    }
    return kept;
  }

  /** Connected only while something can still be answered. */
  function sync() {
    const wanted = placing > 0 || deps.getOrders().some(isOpen);
    if (wanted && !connected) {
      connected = true;
      deps.hub
        .connect()
        .then(() => {
          watchPending();
          return catchUp();
        })
        .catch(() => {
          // The next change tries again.
          connected = false;
        });
    } else if (!wanted && connected) {
      connected = false;
      deps.hub.disconnect();
    } else if (connected) {
      watchPending();
    }
  }

  function watchPending() {
    deps
      .getOrders()
      .filter(order => order.status === 'pending' && order.statusId === null)
      .forEach(order => deps.hub.watch({ orderId: order.orderId, siteHash: order.siteHash }));
  }

  async function processOrder(key: string): Promise<void> {
    if (running.has(key)) {
      return;
    }
    running.add(key);
    try {
      const order = find(key);
      const action = nextAction(order);
      if (!order || !action) {
        return;
      }
      try {
        if (action === 'pay-and-post') {
          update(key, { status: 'finalizing', error: '' });
          if (!order.paymentDone) {
            await deps.pay(order);
            // Saved before the status call: a restart never pays twice.
            update(key, { paymentDone: true });
          }
          await deps.postStatus(find(key) ?? order, STATUS_ACCEPTED);
          update(key, { statusDone: true, status: 'confirmed' });
          deps.toast({
            key: `order:${key}:confirmed`,
            type: 'success',
            title: IN_PROGRESS.toast.confirmedTitle(names(order).no),
            message: IN_PROGRESS.toast.confirmedMessage(names(order).store),
          });
        } else {
          await deps.postStatus(order, STATUS_REJECTED);
          update(key, { statusDone: true, status: 'rejected' });
          rejectedToast(order);
        }
      } catch (error) {
        update(key, { status: 'attention', error: messageOf(error) });
        deps.toast({
          key: `order:${key}:attention`,
          type: 'error',
          title: IN_PROGRESS.toast.attentionTitle(names(order).no),
          message: IN_PROGRESS.toast.attentionMessage,
        });
      }
    } finally {
      running.delete(key);
      sync();
    }
  }

  function onEvent(event: HubEvent) {
    const order = findOrder(deps.getOrders(), event);
    if (!order) {
      // Broadcast to everyone: not ours, unless Place order is still saving it.
      if (placing > 0) {
        early.set(orderKey(event.siteHash ?? '', event.orderId), event.statusId);
      }
      return;
    }
    const answered = applyStatus(order, event.statusId, deps.now());
    if (answered === order) {
      return;
    }
    update(order.key, { statusId: answered.statusId });
    processOrder(order.key);
  }

  /**
   * A rejection missed while disconnected, read from the sales log. Runs
   * after every connect and reconnect, and when the app comes back to the
   * foreground.
   */
  async function catchUp(): Promise<void> {
    if (!deps.isSignedIn() || !deps.getOrders().some(isOpen)) {
      return;
    }
    let logs: LogEntry[];
    try {
      logs = await deps.salesLogs();
    } catch {
      return;
    }
    for (const changed of missedRejections(deps.getOrders(), logs, deps.now())) {
      const { status, statusId, statusDone } = changed;
      update(changed.key, { status, statusId, statusDone });
      rejectedToast(changed);
    }
    sync();
  }

  return {
    start() {
      unsubscribe?.();
      const offEvent = deps.hub.subscribe(onEvent);
      const offReconnect = deps.hub.onReconnected(() => {
        catchUp();
      });
      // Closed for good: connect again while orders still wait for an answer.
      const offClosed = deps.hub.onClosed(() => {
        connected = false;
        sync();
      });
      unsubscribe = () => {
        offEvent();
        offReconnect();
        offClosed();
      };
      const kept = prune();
      // Answered before the app closed, but not finished.
      kept.filter(order => nextAction(order)).forEach(order => processOrder(order.key));
      sync();
    },

    stop() {
      unsubscribe?.();
      unsubscribe = null;
      if (connected) {
        connected = false;
        deps.hub.disconnect();
      }
    },

    /** Place order is running: listen first, so a fast answer isn't missed. */
    beginPlacing() {
      placing += 1;
      sync();
    },

    endPlacing() {
      placing = Math.max(placing - 1, 0);
      if (placing === 0) {
        early.clear();
      }
      sync();
    },

    /** The sale exists: save it, and apply an answer that came first. */
    addOrder(placed: NewOrder): OrderInProgress {
      const now = deps.now();
      const key = orderKey(placed.siteHash, placed.orderId);
      const earlyStatus = early.get(key) ?? early.get(orderKey('', placed.orderId));
      early.delete(key);
      early.delete(orderKey('', placed.orderId));
      const order: OrderInProgress = {
        ...placed,
        key,
        siteHash: placed.siteHash.replace(/ /g, '+'),
        status: 'pending',
        statusId: earlyStatus ?? null,
        paymentDone: false,
        statusDone: false,
        error: '',
        createdAt: now,
        updatedAt: now,
      };
      deps.dispatch(orderAdded(order));
      if (earlyStatus !== undefined) {
        processOrder(key);
      }
      sync();
      return order;
    },

    /** "Retry" on an order that needs attention. */
    retry(key: string) {
      update(key, { status: 'pending', error: '' });
      processOrder(key);
    },

    /** Back in the foreground: connect if the hub is down, and look for missed answers. */
    resume() {
      prune();
      if (connected) {
        catchUp();
      } else {
        // Connecting catches up once it is up; with nothing open there is nothing to miss.
        sync();
      }
    },

    catchUp,
    sync,

    /** Quietly lets go of orders the restaurant hasn't answered in 15 minutes, then listens only if still needed. */
    expire() {
      prune();
      sync();
    },
    /** For tests and the hook: the hub's parsed event. */
    onEvent,
  };
}
