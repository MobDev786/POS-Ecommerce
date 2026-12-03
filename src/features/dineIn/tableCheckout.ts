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
 * Adding from another restaurant starts a fresh basket; while a table is
 * active that would silently drop the table order, so ask first.
 */
export function needsBasketSwitchConfirm(
  table: TableSession | null,
  basket: { merchantId: MerchantId | null; lineCount: number },
  merchantId: MerchantId,
) {
  return Boolean(
    table && basket.merchantId && basket.lineCount > 0 && basket.merchantId !== merchantId,
  );
}
