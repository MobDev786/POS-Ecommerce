import type { BasketLine } from '../basket/basketSlice';
import type { ProductId } from '../../types';
import type { Money } from '../../utils/format';
import { openingStatus, type OutletTiming } from './openingHours';

/**
 * The web's last look at the menu before an order: every line must still be
 * sold, at the price in the basket, and the store must be open.
 */

/** Restaurants and cafés don't count stock (the web's list). */
const UNCOUNTED_STOCK_TYPES = [4, 20];

export function productUnavailable(
  product: { isActiveOnSale?: boolean; totalInventoryCount?: number | string },
  businessTypeId: number,
): boolean {
  if (!product.isActiveOnSale) {
    return true;
  }
  return !UNCOUNTED_STOCK_TYPES.includes(Number(businessTypeId)) && Number(product.totalInventoryCount) <= 0;
}

export type MenuSnapshot = {
  products: { id: ProductId; price: Money; unavailable: boolean }[];
  timings: OutletTiming[] | null;
};

export type PriceChange = { productId: ProductId; name: string; from: Money; to: Money };

export type MenuVerdict =
  | { ok: true }
  | {
      ok: false;
      unavailable: string[];
      priceChanges: PriceChange[];
      closed: boolean;
      /** When closed: the next opening time, and whether that is today. */
      opensAt?: string;
      opensToday?: boolean;
    };

/**
 * A recipe extra is priced by its recipe, so only its availability is
 * checked. A line priced with product options carries their cost in its
 * price, so it can't be compared with the menu's price either.
 */
const priceComparable = (line: BasketLine) =>
  !line.recipeExtra && (Boolean(line.recipe) || !line.optionsSummary);

export function menuVerdict(
  lines: readonly BasketLine[],
  menu: MenuSnapshot,
  options: { isTable: boolean; now: Date },
): MenuVerdict {
  const byId = new Map(menu.products.map(product => [product.id, product]));
  const unavailable: string[] = [];
  const priceChanges: PriceChange[] = [];

  for (const line of lines) {
    const product = byId.get(line.productId);
    if (!product || product.unavailable) {
      unavailable.push(line.name);
    } else if (priceComparable(line) && product.price !== line.unitPrice) {
      priceChanges.push({ productId: line.productId, name: line.name, from: line.unitPrice, to: product.price });
    }
  }

  const status = openingStatus(menu.timings, options.now);
  const closed = !options.isTable && !status.open;
  if (unavailable.length === 0 && priceChanges.length === 0 && !closed) {
    return { ok: true };
  }
  return closed && !status.open
    ? { ok: false, unavailable, priceChanges, closed, opensAt: status.opensAt, opensToday: status.opensToday }
    : { ok: false, unavailable, priceChanges, closed };
}
