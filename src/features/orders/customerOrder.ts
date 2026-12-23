import type { Money } from '../../utils/format';
import type { KitchenStatus } from './orderTracking';

/**
 * A customer's order as the backend's sales log reports it (GetSalesLogs):
 * only what the backend sends, nothing inferred.
 */

export type CustomerOrderItem = {
  /** salesOrderItemID */
  id: string;
  /** orderTrackingID, when the item is tracked. */
  trackingId?: string;
  name: string;
  note?: string;
  quantity: number;
  /** The line's price before its discount. */
  price: Money;
  discount: Money;
  promotionName?: string;
  /** How far this item is in the kitchen (its tracking, or the order's). */
  status?: KitchenStatus;
};

export type CustomerOrder = {
  /** `${siteHash}#${orderId}`: an order id is only unique within its store. */
  key: string;
  orderId: number;
  salesOrderID: string;
  siteHash: string;
  receiptCode: string;
  /** outletName: the outlet it was ordered from. */
  restaurant?: string;
  /** The store's business type (GetBusinessTypes), when known: how the order is worded (orderFlow). */
  businessTypeId?: number;
  /** paymentMethod, as the backend names it. */
  payment?: string;
  /** sellDate, as the backend sends it. */
  placedAt: string;
  statusId: number;
  statusName?: string;
  /** How far the order is, as the web reads it (orderTracking). */
  status: KitchenStatus;
  /** Why the store cancelled it, when it says. */
  reason?: string;
  /** Placed on this phone and still waiting for the restaurant (not in the sales log yet). */
  waiting?: boolean;
  /** "Table 9908", for an order placed at a table, in the app's language. */
  table?: string;
  /**
   * That table as the restaurant names it ("9908"): its POS label once the
   * sales log lists the order, the table link's id before then.
   */
  tableNumber?: string;
  address?: string;
  deliveryFee: Money;
  /** Item prices less their discounts, plus the delivery fee. */
  total: Money;
  items: CustomerOrderItem[];
};

/** What the order's promotions took off: the sum of its items' discounts. */
export const orderDiscount = (order: CustomerOrder): Money =>
  order.items.reduce((sum, item) => sum + item.discount, 0);

/**
 * Whether two order keys name the same order. A store hash can arrive with
 * spaces where it had plus signs (decoded from a URL), so those are equal.
 */
export const sameOrderKey = (a: string, b: string) => a.replace(/ /g, '+') === b.replace(/ /g, '+');

/** How many orders My orders asks GetSalesLogs for at a time. */
export const ORDERS_PAGE_SIZE = 10;

/** One page of My orders, as GetSalesLogs pages them. */
export type CustomerOrderPage = {
  orders: CustomerOrder[];
  /** 1-based. */
  page: number;
  /** The server says another page follows. */
  hasMore: boolean;
  totalRecords: number;
  /** In the growing list of older orders: how many the latest page added that were not shown yet. */
  added?: number;
};
