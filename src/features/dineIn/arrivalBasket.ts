import {
  decodeMerchantId,
  decodeProductId,
  stripIdSuffix,
} from '../../services/remote/mappers/common';
import type { MerchantId, Product } from '../../types';
import type { BasketLine } from '../basket/basketSlice';
import type { TableSession } from './dineInSlice';
import { t } from '../../i18n/setup';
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

/** Bare ids; a basket saved before ids were bare may still carry suffixes. */
const stableProductId = (id: string) => stripIdSuffix(decodeProductId(id).productID);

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
    return { kind: 'cleared', from: basket.merchantName ?? t('app.dineIn.anotherRestaurant') };
  }
  // A basket holding several stores: the table order is this restaurant's only.
  const other = basket.lines.find(line => line.merchantId && !sameOutlet(line.merchantId, arrivalMerchantId));
  if (other) {
    return { kind: 'cleared', from: other.merchantName ?? t('app.dineIn.anotherRestaurant') };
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
    // A price chosen with options includes them, and recipe and extra lines
    // carry the price the recipe set; a plain line takes today's menu price.
    const keepsPrice = Boolean(line.optionsSummary || line.recipe || line.recipeExtra);
    lines.push({
      ...line,
      productId: product.id,
      unitPrice: keepsPrice ? line.unitPrice : product.price,
      stock: product.stock,
    });
  }
  // An extra goes with the recipe line it was chosen on.
  const recipeKeys = new Set(lines.flatMap(l => (l.recipe ? [l.recipe.key] : [])));
  return {
    kind: 'reconciled',
    lines: lines.filter(l => !l.recipeExtra || recipeKeys.has(l.recipeExtra.parentKey)),
    removed,
  };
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
