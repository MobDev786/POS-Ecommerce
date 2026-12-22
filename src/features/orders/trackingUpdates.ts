import { matchEvent, normaliseSiteHash } from '../checkout/hubEvents';
import type { CustomerOrder } from './customerOrder';
import { applyTrackingEvent, shownStatus, statusFromName, type KitchenStatus } from './orderTracking';

/**
 * OrderTrackingUpdated, from the web's order hub: a new status name for a
 * whole order, or for one of its items. Broadcast to every client, so it is
 * matched to our orders by id and store.
 */
export type TrackingUpdate = {
  orderId: number;
  statusName: string;
  trackItemId: number | null;
  isAll: boolean;
  siteHash: string | null;
  /** Why it was cancelled, when the store says. */
  reason: string;
};

const toNumber = (value: unknown) => parseInt(String(value ?? '').split('&&')[0], 10);
const isId = (value: number) => Number.isSafeInteger(value) && value > 0;

export function parseTrackingUpdated(raw: unknown): TrackingUpdate | null {
  const message = (raw ?? {}) as Record<string, unknown>;
  const orderId = toNumber(message.salesOrderId ?? message.SalesOrderId ?? message.salesOrderID ?? message.SalesOrderID);
  const statusName = String(message.orderStatusName ?? message.OrderStatusName ?? '').trim();
  if (!isId(orderId) || !statusName) {
    return null;
  }
  const trackItemId = toNumber(message.trackItemId ?? message.TrackItemId);
  const siteHash = message.siteHash ?? message.SiteHash;
  return {
    orderId,
    statusName,
    trackItemId: isId(trackItemId) ? trackItemId : null,
    isAll: Boolean(message.isAll ?? message.IsAll),
    siteHash: siteHash ? normaliseSiteHash(String(siteHash)) : null,
    reason: String(
      message.reason ?? message.cancelReason ?? message.rejectionReason ?? message.statusReason ?? '',
    ).trim(),
  };
}

/**
 * Where an update moves the accepted order it is about, as shown (see
 * shownStatus), for a table order or an online one; null for a name nobody knows.
 */
export function updateStatus(update: Pick<TrackingUpdate, 'statusName'>, order: Pick<CustomerOrder, 'table'> | undefined): KitchenStatus | null {
  const status = statusFromName(update.statusName);
  return status && shownStatus(status, Boolean(order?.table));
}

/**
 * Applies an update in place (an RTK Query draft), as the web does, with no
 * refetch: a whole-order update moves the order and its items; an item
 * update moves that item (matched by tracking id, then item id) and the
 * order follows its items. False when it is not about one of these orders,
 * or names a status nobody knows.
 */
export function applyTrackingUpdate(orders: CustomerOrder[], update: TrackingUpdate): boolean {
  const index = trackedIndex(orders, update);
  const status = index === -1 ? null : updateStatus(update, orders[index]);
  if (!status || index === -1) {
    return false;
  }
  orders[index] = applyTrackingEvent(orders[index], {
    status,
    trackItemId: update.trackItemId,
    isAll: update.isAll,
    reason: update.reason,
  });
  return true;
}

/**
 * Which order an update is about: by id and store, or by id alone when it
 * names no store. Only the update at the accept carries the siteHash; the
 * item updates after it bring just salesOrderId (seen live), and the web
 * matches on that id alone.
 */
function trackedIndex(orders: readonly CustomerOrder[], update: TrackingUpdate): number {
  if (!update.siteHash) {
    return orders.findIndex(order => order.orderId === update.orderId);
  }
  return matchEvent(orders, { orderId: update.orderId, statusId: 0, siteHash: update.siteHash });
}

/** The order an update is about, if the list has it. */
export function findTrackedOrder(
  orders: readonly CustomerOrder[] | undefined,
  update: TrackingUpdate,
): CustomerOrder | undefined {
  if (!orders) {
    return undefined;
  }
  const index = trackedIndex(orders, update);
  return index === -1 ? undefined : orders[index];
}
