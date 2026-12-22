import { STATUS_ACCEPTED, STATUS_REJECTED, type HubEvent } from '../checkout/hubEvents';
import { IN_PROGRESS } from './copy';
import { orderAdded, orderUpdated, ordersReplaced } from './ordersInProgressSlice';
import { tableOrderCompleted } from '../dineIn/dineInSlice';
import { COMPLETE_ON_ACCEPT } from '../orders/orderTracking';
import {
  answerOrder,
  findOrder,
  isOpen,
  missedRejections,
  nextAction,
  orderKey,
  pruneOrders,
  timedOutOrders,
  transitKey,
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
  watch(order: { orderId: number; siteHash: string; transitOrderId?: number }): void;
};

export type RunnerDeps = {
  getOrders(): OrderInProgress[];
  /** ordersInProgress actions only. */
  dispatch(action: { type: string; payload?: unknown }): unknown;
  /** SaveDelivery for a transit order's new sale; throws when it isn't saved. */
  saveDelivery(order: OrderInProgress): Promise<void>;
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
  'key' | 'status' | 'statusId' | 'paymentDone' | 'statusDone' | 'error' | 'createdAt' | 'updatedAt' | 'deliveryDone'
>;

export type OrderRunner = ReturnType<typeof createOrderRunner>;

const messageOf = (error: unknown) => String((error as { message?: string } | null)?.message ?? '');

export function createOrderRunner(deps: RunnerDeps) {
  let placing = 0;
  let connected = false;
  let unsubscribe: (() => void) | null = null;
  /** Answers that arrived while Place order was still saving the order they name. */
  const early = new Map<string, HubEvent>();
  const earlyKey = (event: HubEvent) =>
    event.transitOrderId ? transitKey(event.siteHash ?? '', event.transitOrderId) : orderKey(event.siteHash ?? '', event.orderId);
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
      title: order.timedOut
        ? IN_PROGRESS.toast.timedOutTitle(names(order).no)
        : IN_PROGRESS.toast.rejectedTitle(names(order).no),
      message: order.timedOut
        ? IN_PROGRESS.toast.timedOutMessage(names(order).store)
        : IN_PROGRESS.toast.rejectedMessage(names(order).store),
    });
  /** Accepted is completed for now (COMPLETE_ON_ACCEPT): a table order then ends the visit to its table. */
  const completed = (order: OrderInProgress) => {
    if (order.tableId != null && COMPLETE_ON_ACCEPT) {
      deps.dispatch(tableOrderCompleted({ siteHash: order.siteHash, tableId: order.tableId }));
    }
  };
  const confirmedToast = (order: OrderInProgress) =>
    deps.toast({
      key: `order:${order.key}:confirmed`,
      type: 'success',
      title: IN_PROGRESS.toast.confirmedTitle(names(order).no),
      message: IN_PROGRESS.toast.confirmedMessage(names(order).store),
    });

  /** Drops what is too old to keep; what is left. */
  function prune(): OrderInProgress[] {
    const orders = deps.getOrders();
    const kept = pruneOrders(orders, deps.now());
    if (kept.length !== orders.length) {
      deps.dispatch(ordersReplaced(kept));
    }
    return kept;
  }

  /** Drops what is too old, and times out what nobody answered in time. */
  function timeOut() {
    prune();
    for (const due of timedOutOrders(deps.getOrders(), deps.now())) {
      update(due.key, { statusId: due.statusId, timedOut: true });
      processOrder(due.key);
    }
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
      .forEach(order =>
        deps.hub.watch({ orderId: order.orderId, siteHash: order.siteHash, transitOrderId: order.transitOrderId }),
      );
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
        if (action === 'transit-confirmed') {
          // Answered without a sale: nothing to pay or post.
          update(key, { paymentDone: true, statusDone: true, status: 'confirmed', error: '' });
          confirmedToast(order);
          completed(order);
        } else if (action === 'transit-rejected') {
          update(key, { statusDone: true, status: 'rejected', error: '' });
          rejectedToast(order);
        } else if (action === 'pay-and-post') {
          update(key, { status: 'finalizing', error: '' });
          // A transit order's address waits for the sale the POS created. A
          // failure doesn't stop the order and isn't tried again (as the web).
          if (order.transit && order.delivery && !order.deliveryDone) {
            try {
              await deps.saveDelivery(order);
            } catch (error) {
              if (__DEV__) {
                console.warn(`[orders] saving the delivery of ${key} failed:`, error);
              }
            }
            update(key, { deliveryDone: true });
          }
          if (!order.paymentDone) {
            await deps.pay(order);
            // Saved before the status call: a restart never pays twice.
            update(key, { paymentDone: true });
          }
          await deps.postStatus(find(key) ?? order, STATUS_ACCEPTED);
          update(key, { statusDone: true, status: 'confirmed' });
          confirmedToast(order);
          completed(order);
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
      // Timed out and said so: it leaves the phone (pruneOrders), as nobody accepted it.
      if (find(key)?.timedOut) {
        prune();
      }
      sync();
    }
  }

  function onEvent(event: HubEvent) {
    const order = findOrder(deps.getOrders(), event);
    if (!order) {
      // Broadcast to everyone: not ours, unless Place order is still saving it.
      if (placing > 0) {
        early.set(earlyKey(event), event);
      }
      return;
    }
    const answered = answerOrder(order, event, deps.now());
    if (answered === order) {
      return;
    }
    const { statusId, salesOrderID, orderId, receiptCode } = answered;
    update(order.key, { statusId, salesOrderID, orderId, receiptCode });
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
      timeOut();
      // Answered before the app closed, but not finished.
      deps.getOrders().filter(order => nextAction(order)).forEach(order => processOrder(order.key));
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

    /** Place order has it (a transit order, or a sale): save it, and apply an answer that came first. */
    addOrder(placed: NewOrder): OrderInProgress {
      const now = deps.now();
      const key =
        placed.transit && placed.transitOrderId
          ? transitKey(placed.siteHash, placed.transitOrderId)
          : orderKey(placed.siteHash, placed.orderId);
      const anyStore = placed.transit ? null : orderKey('', placed.orderId);
      const earlyEvent = early.get(key) ?? (anyStore ? early.get(anyStore) : undefined);
      early.delete(key);
      if (anyStore) {
        early.delete(anyStore);
      }
      const fresh: OrderInProgress = {
        ...placed,
        key,
        siteHash: placed.siteHash.replace(/ /g, '+'),
        status: 'pending',
        statusId: null,
        paymentDone: false,
        statusDone: false,
        deliveryDone: false,
        error: '',
        createdAt: now,
        updatedAt: now,
      };
      const order = earlyEvent ? answerOrder(fresh, earlyEvent, now) : fresh;
      deps.dispatch(orderAdded(order));
      if (earlyEvent) {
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
      timeOut();
      if (connected) {
        catchUp();
      } else {
        // Connecting catches up once it is up; with nothing open there is nothing to miss.
        sync();
      }
    },

    catchUp,
    sync,

    /**
     * Orders the restaurant hasn't answered in 5 minutes are timed out:
     * rejected, said so, nothing charged. Then listens only if still needed.
     */
    expire() {
      timeOut();
      sync();
    },
    /** For tests and the hook: the hub's parsed event. */
    onEvent,
  };
}
