import { matchEvent, normaliseSiteHash } from '../checkout/hubEvents';
import type { CustomerOrder } from './customerOrder';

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
  };
}

/**
 * Applies an update in place (an RTK Query draft). Which id an item update
 * carries isn't documented, so it is matched to the tracking id first, then
 * to the item's own id; an update that matches nothing changes nothing.
 */
export function applyTrackingUpdate(orders: CustomerOrder[], update: TrackingUpdate): void {
  const index = matchEvent(orders, { orderId: update.orderId, statusId: 0, siteHash: update.siteHash });
  if (index === -1) {
    return;
  }
  const order = orders[index];
  if (changesWholeOrder(update)) {
    order.statusName = update.statusName;
    return;
  }
  const item =
    order.items.find(candidate => candidate.trackingId && toNumber(candidate.trackingId) === update.trackItemId) ??
    order.items.find(candidate => toNumber(candidate.id) === update.trackItemId);
  if (item) {
    item.statusName = update.statusName;
  }
}

/**
 * Whether the update is about the whole order rather than one item. Only the
 * name comes with it, so My orders fetches the order again to bring its
 * status id (badge colour, filter, timeline) in line with that name.
 */
export const changesWholeOrder = (update: TrackingUpdate): boolean => update.isAll || update.trackItemId === null;
