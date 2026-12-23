import type { BasketLine } from '../basket/basketSlice';
import { normaliseSiteHash, STATUS_ACCEPTED, STATUS_REJECTED, type HubEvent } from '../checkout/hubEvents';
import type { MerchantId } from '../../types';
import type { Money } from '../../utils/format';
import type { CustomerOrder } from '../orders/customerOrder';
import { STATUS_WAITING } from '../orders/orderProgress';
import { shownStatus, type KitchenStatus } from '../orders/orderTracking';
import { t } from '../../i18n/setup';
import { IN_PROGRESS, storeCopy } from './copy';
import { decodeMerchantId, suffixId } from '../../services/remote/mappers/common';
import { merchantFlow } from '../orders/orderFlow';

/**
 * Orders in progress, as the web storefront keeps them: one entry per store
 * order, saved the moment its sale exists and finished on its own once the
 * restaurant answers. Only rules here — no API, no UI — so every one of them
 * is tested.
 */

export type OrderStatus = 'pending' | 'finalizing' | 'confirmed' | 'rejected' | 'attention';

export type OrderItem = {
  key: string;
  name: string;
  qty: number;
  /** Cents, as the basket keeps prices. */
  unitPrice: Money;
  /** Cents, after the line's discount. */
  amount: Money;
  /** The basket line it was ordered from, so "Add items to basket" puts it back. */
  line: BasketLine;
};

export type OrderInProgress = {
  /** `siteHash:orderId`, the siteHash normalised (orderKey). */
  key: string;
  siteHash: string;
  merchantId: MerchantId;
  storeName: string;
  /** "57&&_<guid>", as the Helper returned it. */
  salesOrderID: string;
  orderId: number;
  receiptCode: string;
  /** The encoded outlet the sale was placed with; payment and status reuse it. */
  outletEnc: string;
  items: OrderItem[];
  /** Euros from here on, as the sale payload (AmountToPay) has them. */
  subtotal: number;
  tax: number;
  discount: number;
  deliveryFee: number;
  total: number;
  /** The promotions the order's lines carry, for the status post. */
  promoCodeIDs: string[];
  /** Euros saved, sent as the status' TotalSavings. */
  savings: number;
  address: string;
  phone: string;
  status: OrderStatus;
  statusId: number | null;
  /**
   * Placed with PlaceTransitOrder (every order since the transit flow): it
   * waits in the store's transit tables, with no sale, until the POS answers.
   * Then salesOrderID and receiptCode are the sale the POS created.
   */
  transit?: boolean;
  transitOrderId?: number;
  /** SaveDelivery's body, sent once the POS has created the sale; null for pickup. */
  delivery?: Record<string, unknown> | null;
  /** SaveDelivery was tried (it never blocks the order, and is not retried). */
  deliveryDone?: boolean;
  /** Nobody answered in time: said so, then dropped from the phone (pruneOrders). */
  timedOut?: boolean;
  /**
   * Sent to this table with SelfCheckout: a transit order whose bill is
   * settled at the table, so its answer is only shown, never paid or posted.
   */
  tableId?: number;
  /** That table as the POS names it ("5969"), from SelfCheckout's answer; tableId when it gave none. */
  tableNumber?: string;
  /**
   * The kitchen's latest word on an accepted order, from the tracking hub,
   * for while My orders (GetSalesLogs) does not list it yet.
   */
  kitchen?: KitchenStatus;
  kitchenReason?: string;
  paymentDone: boolean;
  statusDone: boolean;
  error: string;
  createdAt: number;
  updatedAt: number;
};

export const OPEN_TTL_MS = 6 * 60 * 60 * 1000;
export const FINISHED_TTL_MS = 12 * 60 * 60 * 1000;
/** "Still waiting for the restaurant": shown before the accept window runs out. */
export const SLOW_AFTER_MS = 3 * 60 * 1000;
/**
 * An order the restaurant hasn't answered 5 minutes after it was placed is
 * timed out, as the web's timeOutOrder: rejected and said so, nothing
 * charged. A transit order has nothing to post; one with a sale gets 11.
 */
export const ACCEPT_WINDOW_MS = 5 * 60 * 1000;
/** Sales log statuses that mean the order will never be accepted. */
const LOG_REJECTED = new Set([11, 13, 14, 15]);

export const orderKey = (siteHash: string, orderId: number) => `${normaliseSiteHash(siteHash)}:${orderId}`;
/** A transit order's key: "<siteHash>:T<transitOrderId>", as the web keys it. */
export const transitKey = (siteHash: string, transitOrderId: number) =>
  `${normaliseSiteHash(siteHash)}:T${transitOrderId}`;

export const isOpen = (order: Pick<OrderInProgress, 'status'>) =>
  order.status === 'pending' || order.status === 'finalizing' || order.status === 'attention';

/**
 * What the orders-in-progress card and pill show. An accepted order leaves
 * them: the rest of its journey (prepared, served) is finished by the
 * restaurant or the web, so it is followed in My orders instead of waiting
 * here. A rejected one stays until dismissed, so it is seen.
 */
export const onOrdersCard = <T extends Pick<OrderInProgress, 'status'>>(orders: readonly T[]): T[] =>
  orders.filter(order => order.status !== 'confirmed');

/** Still with the restaurant: placed, not answered, nothing paid. */
const unanswered = (order: OrderInProgress) =>
  order.status === 'pending' &&
  !order.paymentDone &&
  order.statusId !== STATUS_ACCEPTED &&
  order.statusId !== STATUS_REJECTED;

const placedAt = (order: OrderInProgress) => Number(order.createdAt || order.updatedAt || 0);

/** Placed 5 minutes ago and still unanswered: due to be timed out. */
export const waitExpired = (order: OrderInProgress, now: number) =>
  unanswered(order) && now - placedAt(order) >= ACCEPT_WINDOW_MS;

/** Milliseconds until the next unanswered order reaches 5 minutes; null if none waits. */
export function expiresIn(orders: readonly OrderInProgress[], now: number): number | null {
  const waits = orders.filter(unanswered).map(order => Math.max(placedAt(order) + ACCEPT_WINDOW_MS - now, 0));
  return waits.length > 0 ? Math.min(...waits) : null;
}

/** The hub broadcasts to everyone: an event is ours only if it names one of our orders. */
export function findOrder(orders: readonly OrderInProgress[], event: HubEvent): OrderInProgress | null {
  // An order id is only unique within its store: an event that names no store is not ours.
  const { siteHash } = event;
  if (!siteHash) {
    return null;
  }
  const sameStore = (order: OrderInProgress) => normaliseSiteHash(order.siteHash) === normaliseSiteHash(siteHash);
  return (
    orders.find(order =>
      event.transitOrderId
        ? order.transit === true && order.transitOrderId === event.transitOrderId && sameStore(order)
        : !order.transit && order.orderId === event.orderId && sameStore(order),
    ) ?? null
  );
}

/**
 * The restaurant's answer applied to its order: the status, and for a transit
 * order the sale the POS created and its receipt. The same object back when
 * there is nothing new.
 */
export function answerOrder(order: OrderInProgress, event: HubEvent, now: number): OrderInProgress {
  // The POS answers a table order with 3 (seen live): anything but a refusal accepts it.
  const statusId = order.tableId != null && event.statusId !== STATUS_REJECTED ? STATUS_ACCEPTED : event.statusId;
  const answered = applyStatus(order, statusId, now);
  if (answered === order || !event.transitOrderId) {
    return answered;
  }
  return {
    ...answered,
    // The sale APIs need it encoded ("57" → "57&&_<guid>"), as the web's encryptid.
    salesOrderID: event.salesOrderID ? suffixId(event.salesOrderID) : answered.salesOrderID,
    orderId: event.salesOrderID ? event.orderId : answered.orderId,
    receiptCode: event.receiptCode || answered.receiptCode,
  };
}

/** The same object back when there is nothing new: our own status echoing, or a repeat. */
export function applyStatus(order: OrderInProgress, statusId: number, now: number): OrderInProgress {
  if (order.statusDone || order.statusId === statusId) {
    return order;
  }
  // Once the restaurant has accepted or rejected, a later status (the POS
  // moving the order along) must not erase what is still to be done.
  const decided = (id: number | null) => id === STATUS_ACCEPTED || id === STATUS_REJECTED;
  if (decided(order.statusId) && !decided(statusId)) {
    return order;
  }
  return { ...order, statusId, updatedAt: now };
}

export type NextAction = 'pay-and-post' | 'post-rejected' | 'transit-confirmed' | 'transit-rejected';

/**
 * What an answered order still needs; null while waiting or once finished.
 * A transit order answered without a sale has nothing to pay or post: it is
 * only settled here (the web's "transit-" actions).
 */
export function nextAction(order: OrderInProgress | undefined | null): NextAction | null {
  if (!order || order.statusDone) {
    return null;
  }
  // A table order's bill is settled at the table: nothing to pay or post.
  const hasSale = order.tableId == null && (!order.transit || Boolean(order.salesOrderID));
  if (order.statusId === STATUS_ACCEPTED) {
    return hasSale ? 'pay-and-post' : 'transit-confirmed';
  }
  if (order.statusId === STATUS_REJECTED) {
    return hasSale ? 'post-rejected' : 'transit-rejected';
  }
  return null;
}

/**
 * Orders nobody answered within the accept window, now timed out: rejected
 * like a refusal, nothing charged (the web's timeOutOrder).
 */
export function timedOutOrders(orders: readonly OrderInProgress[], now: number): OrderInProgress[] {
  return orders
    .filter(order => waitExpired(order, now) && order.statusId === null)
    .map(order => ({ ...order, statusId: STATUS_REJECTED, timedOut: true, updatedAt: now }));
}

/**
 * Old entries go: open ones after 6 hours, finished ones after 12, and one
 * nobody accepted in 5 minutes as soon as it has been timed out. An order
 * that was paid but whose status wasn't posted stays, however old: it still
 * has to be finished, and must never be paid again.
 */
export function pruneOrders(orders: readonly OrderInProgress[], now: number): OrderInProgress[] {
  return orders.filter(order => {
    if (order.paymentDone && !order.statusDone) {
      return true;
    }
    if (order.timedOut && order.statusDone) {
      return false;
    }
    const age = now - Number(order.updatedAt || order.createdAt || 0);
    return age <= (isOpen(order) ? OPEN_TTL_MS : FINISHED_TTL_MS);
  });
}

export type LogEntry = { orderId: number; siteHash: string; statusId: number };

/**
 * A rejection the hub event never brought, read from the sales log after a
 * reconnect. A missed acceptance can't be read there, so it waits for the event.
 */
export function missedRejections(
  orders: readonly OrderInProgress[],
  logs: readonly LogEntry[],
  now: number,
): OrderInProgress[] {
  const changed: OrderInProgress[] = [];
  for (const order of orders) {
    // A transit order has no sale to look up until the POS answers.
    if (!isOpen(order) || order.paymentDone || order.transit) {
      continue;
    }
    const log = logs.find(
      entry =>
        entry.orderId === order.orderId &&
        (!entry.siteHash || normaliseSiteHash(entry.siteHash) === normaliseSiteHash(order.siteHash)),
    );
    if (log && LOG_REJECTED.has(log.statusId)) {
      changed.push({ ...order, status: 'rejected', statusId: STATUS_REJECTED, statusDone: true, updatedAt: now });
    }
  }
  return changed;
}

export type StageId = 'pending' | 'slow' | 'finalizing' | 'confirmed' | 'rejected' | 'attention';
/** `timedOut`: rejected because nobody answered ("Cancelled · no answer"). */
export type Stage = { id: StageId; step: number; failed?: boolean; timedOut?: boolean };

/** The stage chip and progress step a row shows. */
export function stage(order: OrderInProgress, now: number): Stage {
  switch (order.status) {
    case 'finalizing':
      return { id: 'finalizing', step: 2 };
    case 'confirmed':
      return { id: 'confirmed', step: 4 };
    case 'rejected':
      return order.timedOut ? { id: 'rejected', step: 1, failed: true, timedOut: true } : { id: 'rejected', step: 1, failed: true };
    case 'attention':
      return { id: 'attention', step: order.statusId === STATUS_REJECTED ? 1 : 2 };
    default:
      return { id: now - Number(order.createdAt || now) > SLOW_AFTER_MS ? 'slow' : 'pending', step: 1 };
  }
}

export type Scenario = 'waiting' | 'completing' | 'completed' | 'cancelled';

/** What the screen after Place order says about the orders it created. */
export function scenarioOf(orders: readonly Pick<OrderInProgress, 'status'>[]): Scenario {
  if (orders.some(order => order.status === 'rejected')) {
    return 'cancelled';
  }
  if (orders.length > 0 && orders.every(order => order.status === 'confirmed')) {
    return 'completed';
  }
  return orders.some(order => order.status === 'finalizing' || order.status === 'confirmed')
    ? 'completing'
    : 'waiting';
}

const pad = (value: number) => String(value).padStart(2, '0');

/** The phone's time as the sales log writes sellDate: "2026-12-11T10:05:00", no zone. */
function localStamp(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

/**
 * Where tapping an order in progress leads. Until the restaurant confirms it,
 * the server's order list may not have it yet, so its details would come up
 * empty: such an order opens its own tracking screen instead.
 */
export function opensTracking(order: OrderInProgress): boolean {
  return order.status !== 'confirmed';
}

/**
 * How My orders shows a failed list. The page itself (heading, filters) always
 * stays: a notice above orders still waiting on this phone, so they are not
 * hidden behind the error, or a panel with Try again where the list would be.
 */
export function ordersFailureView(isError: boolean, listed: number): 'none' | 'notice' | 'panel' {
  if (!isError) {
    return 'none';
  }
  return listed > 0 ? 'notice' : 'panel';
}

/** The order's store's business type, from its merchant id, when it has one. */
const businessTypeOf = (order: OrderInProgress): Pick<CustomerOrder, 'businessTypeId'> => {
  const { businessTypeID } = decodeMerchantId(order.merchantId ?? '');
  return businessTypeID ? { businessTypeId: businessTypeID } : {};
};

/** "Table 21" on a row from a table order: the table link's id, until the sales log gives the POS's name. */
const tableOf = (order: OrderInProgress): Pick<CustomerOrder, 'table' | 'tableNumber'> => {
  if (order.tableId == null) {
    return {};
  }
  const tableNumber = order.tableNumber || String(order.tableId);
  return { table: t('callWaiter.table', { table: tableNumber }), tableNumber };
};

/**
 * My orders' rows for orders still with the restaurant that the server's
 * list doesn't have yet, newest first, so a customer sees what they just
 * placed straight away. `listed` is the server list's keys (siteHash#orderId).
 */
export function localWaitingOrders(
  orders: readonly OrderInProgress[],
  listed: readonly string[],
  now: number,
): CustomerOrder[] {
  const known = new Set(listed.map(key => key.replace(/ /g, '+')));
  return orders
    .filter(order => unanswered(order) && !waitExpired(order, now))
    .filter(order => !known.has(orderDetailKey(order).replace(/ /g, '+')))
    .sort((a, b) => placedAt(b) - placedAt(a))
    .map(order => ({
      key: orderDetailKey(order),
      orderId: order.orderId,
      salesOrderID: order.salesOrderID,
      siteHash: order.siteHash,
      receiptCode: order.receiptCode || String(order.orderId),
      restaurant: order.storeName || undefined,
      ...businessTypeOf(order),
      placedAt: localStamp(placedAt(order)),
      statusId: STATUS_WAITING,
      statusName: storeCopy(merchantFlow(order.merchantId)).stage(stage(order, now).id === 'slow' ? 'slow' : 'pending'),
      status: 'Preparing' as const,
      waiting: true,
      ...tableOf(order),
      address: order.address || undefined,
      // Euros here, cents in My orders.
      deliveryFee: Math.round(order.deliveryFee * 100),
      total: Math.round(order.total * 100),
      items: order.items.map(item => ({
        id: item.key,
        name: item.name,
        quantity: item.qty,
        price: item.amount,
        discount: 0,
      })),
    }));
}

/**
 * An accepted order as My orders shows one, from the app's own copy: for the
 * live order while GetSalesLogs does not list it (seen live: orders the POS
 * accepted from the transit tables were missing from it), shown as
 * shownStatus shows it: a table order completed, an online one at most Ready.
 */
export function localAcceptedOrder(order: OrderInProgress): CustomerOrder {
  const status = shownStatus(order.kitchen ?? 'Preparing', order.tableId != null);
  return {
    key: orderDetailKey(order),
    orderId: order.orderId,
    salesOrderID: order.salesOrderID,
    siteHash: order.siteHash,
    receiptCode: order.receiptCode || String(order.orderId),
    restaurant: order.storeName || undefined,
    ...businessTypeOf(order),
    placedAt: localStamp(placedAt(order)),
    statusId: order.statusId ?? STATUS_ACCEPTED,
    status,
    ...(status === 'Cancelled' && order.kitchenReason ? { reason: order.kitchenReason } : {}),
    ...tableOf(order),
    address: order.address || undefined,
    // Euros here, cents in My orders.
    deliveryFee: Math.round(order.deliveryFee * 100),
    total: Math.round(order.total * 100),
    items: order.items.map(item => ({
      id: item.key,
      name: item.name,
      quantity: item.qty,
      price: item.amount,
      discount: 0,
      status,
    })),
  };
}

/**
 * My orders' rows from this phone that the server's list doesn't have: an
 * order from the moment it is placed until it is accepted, or until 5
 * minutes pass unanswered; an accepted one until the server lists it (it may
 * never: GetSalesLogs left out orders accepted from the transit tables).
 * `listed` is the server list's keys (siteHash#orderId).
 */
export function localOrders(orders: readonly OrderInProgress[], listed: readonly string[], now: number): CustomerOrder[] {
  const known = new Set(listed.map(key => key.replace(/ /g, '+')));
  const accepted = orders
    .filter(order => order.status === 'confirmed' && !known.has(orderDetailKey(order).replace(/ /g, '+')))
    .map(localAcceptedOrder);
  return withLocalOrders(localWaitingOrders(orders, listed, now), accepted);
}

/**
 * Orders from this phone among the server's, newest first by when they were
 * placed. Both stamps are written "2026-12-11T10:05:00", so they sort as text;
 * a local one goes first on a tie.
 */
export function withLocalOrders<T extends Pick<CustomerOrder, 'placedAt'>>(local: readonly T[], listed: readonly T[]): T[] {
  return [...local, ...listed]
    .map((order, index) => ({ order, index }))
    .sort((a, b) => (b.order.placedAt ?? '').localeCompare(a.order.placedAt ?? '') || a.index - b.index)
    .map(({ order }) => order);
}

/** The accepted order the live order is about, by the key Track opened it with. */
export function findLocalAccepted(orders: readonly OrderInProgress[], key: string): OrderInProgress | undefined {
  const wanted = key.replace(/ /g, '+');
  return orders.find(order => order.status === 'confirmed' && orderDetailKey(order).replace(/ /g, '+') === wanted);
}

/** The accepted order a kitchen update is about: by sale id, and store when it names one. */
export function localTrackedOrder(
  orders: readonly OrderInProgress[],
  update: { orderId: number; siteHash: string | null },
): OrderInProgress | undefined {
  return orders.find(
    order =>
      order.status === 'confirmed' &&
      order.orderId === update.orderId &&
      (!update.siteHash || normaliseSiteHash(order.siteHash) === normaliseSiteHash(update.siteHash)),
  );
}

/** "sent just now / N min ago / N hours ago". */
export function sentAgo(createdAt: number, now: number): { key: 'justNow' | 'minutesAgo' | 'hoursAgo'; count: number } {
  const minutes = Math.floor(Math.max(now - createdAt, 0) / 60000);
  if (minutes < 1) {
    return { key: 'justNow', count: 0 };
  }
  return minutes < 60 ? { key: 'minutesAgo', count: minutes } : { key: 'hoursAgo', count: Math.floor(minutes / 60) };
}

/** The lines "Add items to basket" puts back. */
export function restoreLines(order: OrderInProgress): BasketLine[] {
  return order.items.filter(item => item.line && item.qty > 0).map(item => ({ ...item.line, quantity: item.qty }));
}

export type OrdersSummary = {
  title: string;
  subtitle: string;
  /** An order was not accepted or needs a retry. */
  alert: boolean;
  /** Nothing is open: the finished orders can be dismissed at once. */
  dismissible: boolean;
  look: 'waiting' | 'accepted' | 'alert';
};

/** How an order is named to the customer: its store and its number. */
export function orderIdentity(order: OrderInProgress): { store: string; code: string } {
  return {
    store: order.storeName || storeCopy(merchantFlow(order.merchantId)).theRestaurant,
    code: order.receiptCode || String(order.orderId),
  };
}

/** A confirmed order's kitchen status, as My orders has it, by its key there (orderDetailKey). */
export type KitchenOf = (orderKey: string) => KitchenStatus | undefined;

/** What the Home card says of a confirmed order once the kitchen moved it on; Preparing keeps "Confirmed". */
const KITCHEN_TITLE: Partial<Record<KitchenStatus, string>> = {
  Ready: 'orders.card.ready',
  'Out for delivery': 'orders.card.onTheWay',
  Delivered: 'orders.notice.deliveredTitle',
  Cancelled: 'orders.notice.cancelledTitle',
};

/** The Home card and basket pill: the orders in progress in one line (newest first). */
export function ordersSummary(orders: readonly OrderInProgress[], kitchenOf?: KitchenOf): OrdersSummary | null {
  if (orders.length === 0) {
    return null;
  }
  const open = orders.filter(isOpen);
  const needing = orders.find(order => order.status === 'rejected' || order.status === 'attention');
  const shown = needing ?? open[0] ?? orders[0];
  const { store, code } = orderIdentity(shown);
  const subtitle = `${store} · #${code}`;
  const dismissible = open.length === 0;
  if (needing) {
    return { title: IN_PROGRESS.pillAlert, subtitle, alert: true, dismissible, look: 'alert' };
  }
  if (open.length > 0) {
    return { title: IN_PROGRESS.pill(open.length), subtitle, alert: false, dismissible, look: 'waiting' };
  }
  const kitchen = shown.status === 'confirmed' ? kitchenOf?.(orderDetailKey(shown)) : undefined;
  if (kitchen === 'Cancelled') {
    return { title: t(KITCHEN_TITLE.Cancelled!), subtitle, alert: true, dismissible, look: 'alert' };
  }
  const title = kitchen && KITCHEN_TITLE[kitchen] ? t(KITCHEN_TITLE[kitchen]!) : IN_PROGRESS.stage.confirmed;
  return { title, subtitle, alert: false, dismissible, look: 'accepted' };
}

export type OrdersCard =
  | { kind: 'single'; summary: OrdersSummary; order: OrderInProgress }
  | { kind: 'multiple'; count: number; title: string; alert: boolean };

/**
 * The Home card: one order keeps its own line (ordersSummary); two or more
 * become a count that opens the list of them, flagged when one needs the
 * customer.
 */
export function ordersCard(orders: readonly OrderInProgress[], kitchenOf?: KitchenOf): OrdersCard | null {
  if (orders.length === 0) {
    return null;
  }
  if (orders.length === 1) {
    return { kind: 'single', summary: ordersSummary(orders, kitchenOf)!, order: orders[0] };
  }
  return {
    kind: 'multiple',
    count: orders.length,
    title: IN_PROGRESS.title,
    alert: orders.some(order => order.status === 'rejected' || order.status === 'attention'),
  };
}

/** The order's key in My orders, to open its progress there. */
export const orderDetailKey = (
  order: Pick<OrderInProgress, 'siteHash' | 'orderId'> & Partial<Pick<OrderInProgress, 'transit' | 'transitOrderId' | 'salesOrderID'>>,
) =>
  order.transit && !order.salesOrderID ? `${order.siteHash}#T${order.transitOrderId}` : `${order.siteHash}#${order.orderId}`;

export type OrderScreen =
  | { name: 'WaitingForRestaurant'; params: { keys: string[] } }
  | { name: 'LiveOrder'; params: { orderKey: string } }
  | { name: 'TableOrderSent'; params: TableOrderParams };

export type TableOrderParams = {
  /** The order in progress, followed while the restaurant answers. */
  orderKey?: string;
  tableId: number;
  /** The table as the POS names it, once My orders has that name; tableId otherwise. */
  tableNumber?: string;
  restaurantName: string;
  reference: string;
  /** Units ordered, and the total sent in cents (absent when unknown). */
  itemCount: number;
  total?: Money;
};

/**
 * Where tapping an order in progress goes, from the Home card or the list:
 * its progress while the restaurant has it, the live order once confirmed.
 * A table order has its own confirmation, which follows the answer.
 */
export function orderScreen(order: OrderInProgress): OrderScreen {
  if (order.tableId != null) {
    return {
      name: 'TableOrderSent',
      params: {
        orderKey: order.key,
        tableId: order.tableId,
        ...(order.tableNumber ? { tableNumber: order.tableNumber } : {}),
        restaurantName: order.storeName,
        reference: `#${order.transitOrderId ?? order.orderId}`,
        itemCount: order.items.reduce((count, item) => count + item.qty, 0),
        total: Math.round(order.total * 100),
      },
    };
  }
  return opensTracking(order)
    ? { name: 'WaitingForRestaurant', params: { keys: [order.key] } }
    : { name: 'LiveOrder', params: { orderKey: orderDetailKey(order) } };
}

export type RowAction = 'retry' | 'reorder' | 'track' | 'support' | 'dismiss';

/** An order row's buttons, as on the web, in the order they are shown. */
export function rowActions(id: StageId, { hasItems, canContact }: { hasItems: boolean; canContact: boolean }): RowAction[] {
  const actions: RowAction[] = [];
  if (id === 'attention') {
    actions.push('retry');
  }
  if (id === 'rejected' && hasItems) {
    actions.push('reorder');
  }
  if (id === 'confirmed') {
    actions.push('track');
  }
  if ((id === 'slow' || id === 'attention') && canContact) {
    actions.push('support');
  }
  if (id === 'rejected' || id === 'confirmed') {
    actions.push('dismiss');
  }
  return actions;
}

/** What only an order's own row offers: the tracking screen has no other button for these. */
const ROW_ONLY: readonly RowAction[] = ['retry', 'reorder', 'support'];

/**
 * Whether the tracking screen lists its orders under the progress. One order
 * is already described by the screen above, so its row only repeats it,
 * unless the customer has something to do that only the row offers (retry a
 * payment, reorder a rejected order, contact support about a slow one).
 */
export function showsOrderList(orders: readonly OrderInProgress[], now: number, canContact: boolean): boolean {
  if (orders.length !== 1) {
    return orders.length > 1;
  }
  const [order] = orders;
  return rowActions(stage(order, now).id, { hasItems: order.items.length > 0, canContact }).some(action =>
    ROW_ONLY.includes(action),
  );
}

/** Orders still with the restaurant or being confirmed: the pill's dot pulses for them. */
export const waitingInPanel = (orders: readonly Pick<OrderInProgress, 'status'>[]) =>
  orders.filter(order => order.status === 'pending' || order.status === 'finalizing').length;
