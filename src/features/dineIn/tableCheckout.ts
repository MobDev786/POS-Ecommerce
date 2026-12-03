import type { MerchantId } from '../../types';
import type { TableSession } from './dineInSlice';

/** The basket is a table order when it holds the table restaurant's items. */
export function isTableBasket(table: TableSession | null, basketMerchantId: MerchantId | null) {
  return Boolean(table && basketMerchantId && table.merchantId === basketMerchantId);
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
