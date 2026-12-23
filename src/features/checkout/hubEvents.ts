import { ORDER_STATUS } from '../../constants/orderStatus';

/**
 * The order hub's OrderAccepted event, read as the web storefront reads it.
 */

export type HubEvent = {
  /** The sale's number; 0 for a transit order answered without a sale. */
  orderId: number;
  statusId: number;
  /** Normalised (spaces back to "+"); null when the event names no store. */
  siteHash: string | null;
  /** A transit order's answer: the transit id Place order got back. */
  transitOrderId?: number;
  /** The sale the POS created for it, as sent ("57&&_<guid>"); null without one. */
  salesOrderID?: string | null;
  /** That sale's receipt; empty when not sent. */
  receiptCode?: string;
};

/** The restaurant accepted the order: the sale is Completed. */
export const STATUS_ACCEPTED = ORDER_STATUS.Completed;
/** The restaurant turned the order down: the sale is Voided. */
export const STATUS_REJECTED = ORDER_STATUS.Voided;

/** A siteHash's "+" can arrive as a space after URL decoding. */
export const normaliseSiteHash = (value: string) => value.replace(/ /g, '+').trim();

const toNumber = (value: unknown) => parseInt(String(value ?? '').split('&&')[0], 10);

const isId = (value: number) => Number.isSafeInteger(value) && value > 0;

/**
 * OrderAccepted, as the web reads it. A transit order's answer carries its
 * transitOrderId, and the sale the POS created for it (salesOrderId) with
 * that sale's receipt; any other answer names the sale only.
 */
export function parseOrderAccepted(raw: unknown): HubEvent | null {
  const message = (raw ?? {}) as Record<string, unknown>;
  const rawSale = message.salesOrderId ?? message.SalesOrderId ?? message.salesOrderID ?? message.SalesOrderID;
  const orderId = toNumber(rawSale ?? message.orderId);
  const transitOrderId = toNumber(message.transitOrderId ?? message.TransitOrderId ?? message.TransitOrderID);
  const statusId = toNumber(message.statusId ?? message.StatusId ?? message.StatusID);
  if (!isId(statusId)) {
    return null;
  }
  const siteHashRaw = message.siteHash ?? message.SiteHash;
  const siteHash = siteHashRaw ? normaliseSiteHash(String(siteHashRaw)) : null;
  if (isId(transitOrderId)) {
    const hasSale = isId(orderId);
    return {
      orderId: hasSale ? orderId : 0,
      transitOrderId,
      salesOrderID: hasSale ? String(rawSale ?? orderId) : null,
      statusId,
      siteHash,
      receiptCode: String(message.receiptCode ?? message.ReceiptCode ?? ''),
    };
  }
  if (!isId(orderId)) {
    return null;
  }
  return { orderId, statusId, siteHash };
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
