import type { MerchantId } from '../../types';
import type { VoiceOrderContext } from './voiceOrderTypes';

/** BasketBar's bar height, and the orders pill above it with its gap. */
const BASKET_BAR = 58;
const ORDERS_PILL = 44;
const GAP = 12;

/** How high the floating mic sits so it clears what floats under it. */
export function fabBottom({ base, basketBar, ordersPill }: { base: number; basketBar: boolean; ordersPill: boolean }): number {
  if (!basketBar && !ordersPill) {
    return base;
  }
  return base + (basketBar ? BASKET_BAR : 0) + (ordersPill ? ORDERS_PILL : 0) + GAP;
}

/** Ordering at this restaurant's table, or delivery from it. */
export function voiceOrderContext({
  merchantId,
  restaurantName,
  table,
  tableLabel,
}: {
  merchantId: MerchantId;
  restaurantName: string;
  table: { merchantId: MerchantId; tableId: number } | null;
  tableLabel: string;
}): VoiceOrderContext {
  if (table && table.merchantId === merchantId) {
    return { type: 'dineIn', restaurantId: merchantId, restaurantName, tableId: table.tableId, tableLabel };
  }
  return { type: 'delivery', restaurantId: merchantId, restaurantName };
}
