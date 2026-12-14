import type { MerchantId } from '../../types';
import type { ProgressStep } from '../orders/orderProgress';
import type { TableSession } from './dineInSlice';

/**
 * A sent table order's steps. SelfCheckout gives no live status, so it stays
 * where sending leaves it: with the restaurant, to be brought to the table.
 */
export function tableOrderSteps(labels: { sent: string; preparing: string; served: string }): ProgressStep[] {
  return [
    { key: 'sent', label: labels.sent, state: 'done', icon: 'check' },
    { key: 'preparing', label: labels.preparing, state: 'current', icon: 'store' },
    { key: 'served', label: labels.served, state: 'todo', icon: 'bag' },
  ];
}

/** Done after a table order: My orders on All, with nothing to go back to. */
export function tableOrderDoneState() {
  return {
    index: 0,
    routes: [{ name: 'Main' as const, params: { screen: 'OrdersTab' as const, params: { filter: 'All' as const } } }],
  };
}

/**
 * The basket is a table order when every line is the table restaurant's, as
 * on the web: a basket with another store's items is a delivery order.
 */
export function isTableBasket(table: TableSession | null, stores: readonly { merchantId: MerchantId }[]) {
  return Boolean(table && stores.length === 1 && stores[0].merchantId === table.merchantId);
}

/**
 * Whether a restaurant's menu is being read at one of its tables: the table
 * there is active, or a QR scan just opened it and the table is starting. A
 * table menu leaves out delivery, pickup, scheduling and booking.
 */
export function isTableMenu(
  table: TableSession | null,
  merchantId: MerchantId,
  arrivedByScan: boolean,
) {
  return arrivedByScan || table?.merchantId === merchantId;
}

export type PlaceOrderStep = 'not-near' | 'sign-in' | 'send';

/**
 * What tapping Place order does next. Location comes first, so nobody signs
 * up only to learn they are too far away; then a guest signs in; then send.
 */
export function placeOrderStep({
  hasSession,
  isNear,
}: {
  hasSession: boolean;
  isNear: boolean;
}): PlaceOrderStep {
  if (!isNear) {
    return 'not-near';
  }
  return hasSession ? 'send' : 'sign-in';
}

/**
 * Adding from another restaurant starts a fresh basket. While a table is
 * active that can drop something the customer cares about, so say what:
 * - 'table-order': the basket is the table order and the item is from elsewhere;
 * - 'other-basket': the item is for the table and the basket is from elsewhere.
 * Anything else behaves as the app always has.
 */
export function basketSwitchPrompt(
  table: TableSession | null,
  basket: { merchantId: MerchantId | null; lineCount: number },
  merchantId: MerchantId,
): 'table-order' | 'other-basket' | null {
  if (!table || !basket.merchantId || basket.lineCount === 0 || basket.merchantId === merchantId) {
    return null;
  }
  if (basket.merchantId === table.merchantId) {
    return 'table-order';
  }
  return merchantId === table.merchantId ? 'other-basket' : null;
}
