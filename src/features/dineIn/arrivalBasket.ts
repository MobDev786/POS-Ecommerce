import { decodeMerchantId, decodeProductId } from '../../services/remote/mappers/common';
import type { MerchantId, Product } from '../../types';
import type { BasketLine } from '../basket/basketSlice';
import type { TableSession } from './dineInSlice';
import { parseTableLink } from './tableLink';

/**
 * Same restaurant branch? Compares store and outlet only: a merchant id also
 * carries the business type it was browsed under, and a table link may name a
 * different one for the very same outlet.
 */
export function sameOutlet(a: MerchantId, b: MerchantId) {
  const left = decodeMerchantId(a);
  const right = decodeMerchantId(b);
  return left.storeRequestID === right.storeRequestID && left.outletID === right.outletID;
}

/**
 * The product's own id. The backend suffixes ids with a random
 * "&&_<guid>" that changes on every fetch, so only the part before it
 * identifies the same product across fetches.
 */
const stableProductId = (id: string) => decodeProductId(id).productID.split('&&')[0];

export type ArrivalBasketPlan =
  | { kind: 'keep' }
  | { kind: 'cleared'; from: string }
  | { kind: 'reconciled'; lines: BasketLine[]; removed: string[] };

/**
 * What a scan at a table does to the basket already there:
 * - another outlet's basket is cleared (the caller shows a notice);
 * - the same outlet's basket keeps what this menu still sells, re-keyed to
 *   this menu's product ids (so it counts as the table order) with today's
 *   price and stock; anything it no longer sells is dropped and listed.
 */
export function planArrivalBasket(
  basket: { merchantId: MerchantId | null; merchantName: string | null; lines: readonly BasketLine[] },
  arrivalMerchantId: MerchantId,
  menu: readonly Product[],
): ArrivalBasketPlan {
  if (!basket.merchantId || basket.lines.length === 0) {
    return { kind: 'keep' };
  }
  if (!sameOutlet(basket.merchantId, arrivalMerchantId)) {
    return { kind: 'cleared', from: basket.merchantName ?? 'another restaurant' };
  }

  const byStableId = new Map(menu.map(p => [stableProductId(p.id), p]));
  const lines: BasketLine[] = [];
  const removed: string[] = [];
  for (const line of basket.lines) {
    const product = byStableId.get(stableProductId(line.productId));
    if (!product) {
      removed.push(line.name);
      continue;
    }
    lines.push({
      ...line,
      productId: product.id,
      // A price chosen with options includes them; the menu price does not.
      unitPrice: line.optionsSummary ? line.unitPrice : product.price,
      stock: product.stock,
    });
  }
  return { kind: 'reconciled', lines, removed };
}

/**
 * On a cold start with a table still active, ask whether to carry on at the
 * table — unless the app was opened by a table link, which decides itself.
 */
export function shouldOfferTableResume(table: TableSession | null, initialUrl: string | null) {
  if (!table) {
    return false;
  }
  return !initialUrl || parseTableLink(initialUrl).kind === 'not-a-table-link';
}

/**
 * Leaving the table for delivery: with items, carry on with that basket
 * (whether the outlet delivers is not checked — client requirement); with
 * none, start over from home.
 */
export function deliverySwitchDestination(lineCount: number): 'home' | 'basket' {
  return lineCount > 0 ? 'basket' : 'home';
}
