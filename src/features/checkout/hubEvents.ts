/**
 * The order hub's OrderAccepted event, read as the web storefront reads it.
 */

export type HubEvent = {
  orderId: number;
  statusId: number;
  /** Normalised (spaces back to "+"); null when the event names no store. */
  siteHash: string | null;
};

export const STATUS_ACCEPTED = 6;
export const STATUS_REJECTED = 11;

/** A siteHash's "+" can arrive as a space after URL decoding. */
export const normaliseSiteHash = (value: string) => value.replace(/ /g, '+').trim();

const toNumber = (value: unknown) => parseInt(String(value ?? '').split('&&')[0], 10);

export function parseOrderAccepted(raw: unknown): HubEvent | null {
  const message = (raw ?? {}) as Record<string, unknown>;
  const orderId = toNumber(
    message.salesOrderId ?? message.SalesOrderId ?? message.salesOrderID ?? message.SalesOrderID ?? message.orderId,
  );
  const statusId = toNumber(message.statusId ?? message.StatusId ?? message.StatusID);
  if (!Number.isSafeInteger(orderId) || orderId <= 0 || !Number.isSafeInteger(statusId) || statusId <= 0) {
    return null;
  }
  const siteHash = message.siteHash ?? message.SiteHash;
  return { orderId, statusId, siteHash: siteHash ? normaliseSiteHash(String(siteHash)) : null };
}

/**
 * Index of the order the event is for, or -1. The hubs broadcast to every
 * client and an order id is only unique within its store, so an event that
 * names no store is not taken as ours.
 */
export function matchEvent(
  orders: readonly { siteHash: string; orderId?: number }[],
  event: HubEvent,
): number {
  const { siteHash } = event;
  if (!siteHash) {
    return -1;
  }
  return orders.findIndex(order => order.orderId === event.orderId && normaliseSiteHash(order.siteHash) === siteHash);
}
