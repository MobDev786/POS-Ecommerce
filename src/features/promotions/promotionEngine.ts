import type { BasketLine } from '../basket/basketSlice';
import { lineKey } from '../basket/recipeLines';
import { decodeProductId } from '../../services/remote/mappers/common';
import type { Money } from '../../utils/format';
import { k4, w4 } from './webEngine';

/**
 * The app's side of the web's promotion engine: basket lines in, each line's
 * discount out, in the app's cents. The engine itself is the web's own code
 * (webEngine.js), so the backend's check agrees with it to the cent.
 */

/** One promotion as GetEcommerceSalePromotionDetails sends it; the engine reads it as is. */
export type RawPromotion = Record<string, unknown>;

export type LinePromotion = {
  /** The primary promotion's id, as the sale and status calls send it. */
  id: string;
  name: string;
  amount: Money;
  percentage: number;
  /** Every promotion that went into the amount, for display. */
  names: string[];
};

/** Keyed by lineKey(line). */
export type PromotionMap = Record<string, LinePromotion>;

/** The web's extractList: every envelope shape it accepts, active promotions only. */
export function extractPromotionList(response: unknown): RawPromotion[] {
  const list = (value: unknown): RawPromotion[] => {
    if (Array.isArray(value)) {
      return value.flatMap(list);
    }
    const envelope = (value ?? {}) as { data?: unknown; promotions?: unknown };
    const data = envelope.data as { promotions?: unknown; data?: unknown } | null | undefined;
    if (Array.isArray(data)) {
      return data as RawPromotion[];
    }
    if (Array.isArray(data?.promotions)) {
      return data.promotions as RawPromotion[];
    }
    if (Array.isArray(data?.data)) {
      return data.data as RawPromotion[];
    }
    return Array.isArray(envelope.promotions) ? (envelope.promotions as RawPromotion[]) : [];
  };
  return list(response).filter(promotion => promotion?.isActive !== false);
}

const bareId = (id: string) => id.split('&&')[0].split('@')[0];

/** Each line's discount from the store's promotions, as the web works it out. */
export function basketPromotions(
  lines: readonly BasketLine[],
  promotions: readonly RawPromotion[],
  outletId: number,
): PromotionMap {
  if (lines.length === 0 || promotions.length === 0) {
    return {};
  }
  const items = lines.map(line => ({
    qty: line.quantity,
    product: {
      id: lineKey(line),
      productId: bareId(decodeProductId(line.productId).productID),
      basePrice: line.unitPrice / 100,
      name: line.name,
      categoryID: line.categoryId ?? null,
    },
  }));
  const result = k4(w4(items), promotions, {
    selectedOutlet: { id: outletId },
    getIsTaxExclusive: true,
  });

  const map: PromotionMap = {};
  for (const [key, promo] of Object.entries(result)) {
    const amount = Math.round(Number(promo.amount || 0) * 100);
    if (amount <= 0) {
      continue;
    }
    const names = promo.promotionAllocations?.length
      ? promo.promotionAllocations.map(allocation => allocation.name)
      : [promo.name];
    map[key] = {
      id: String(promo.id),
      name: promo.name,
      amount,
      percentage: Number(promo.discountPercentage || 0),
      names: [...new Set(names.filter(Boolean))],
    };
  }
  return map;
}

/**
 * The basket's discounts when it holds several stores, as the web works them
 * out: each store's lines priced with that store's promotions and outlet.
 * Line keys can't collide across stores (product ids embed the store). Null
 * when any store's promotions can't be priced.
 */
export function storesPromotions(
  stores: readonly { merchantId: string; outletId: number; lines: readonly BasketLine[] }[],
  lists: Readonly<Record<string, readonly RawPromotion[]>>,
): PromotionMap | null {
  const map: PromotionMap = {};
  for (const store of stores) {
    const priced = safeBasketPromotions(store.lines, lists[store.merchantId] ?? [], store.outletId);
    if (priced === null) {
      return null;
    }
    Object.assign(map, priced);
  }
  return map;
}

export const discountTotal = (map: PromotionMap): Money =>
  Object.values(map).reduce((sum, promo) => sum + promo.amount, 0);

/** GetEcommerceSalePromotionDetails' path and query: `/{enc(outlet)}?siteHash=`. */
export const promotionsSuffix = (
  outletId: number,
  siteHash: string,
  enc: (id: number | string) => string,
): string => `/${encodeURIComponent(enc(outletId))}?siteHash=${encodeURIComponent(siteHash)}`;

export type PromotionsRequest = { siteHash: string; outletId: number };

/** Several stores' promotions in one request, keyed by merchant id in the answer. */
export type StoresPromotionsRequest = { stores: { merchantId: string; siteHash: string; outletId: number }[] };

export type PromotionsStatus = 'loading' | 'error' | 'ready';

/**
 * Where the basket's promotions stand. Place order waits for `ready`, so an
 * order never goes out without the discounts the backend will expect.
 */
/**
 * basketPromotions, or null when the engine throws on an unexpected list, so
 * the basket shows a retry instead of crashing.
 */
export function safeBasketPromotions(
  lines: readonly BasketLine[],
  promotions: readonly RawPromotion[],
  outletId: number,
): PromotionMap | null {
  try {
    return basketPromotions(lines, promotions, outletId);
  } catch {
    return null;
  }
}

export function promotionsStatus(state: {
  hasLines: boolean;
  hasStore: boolean;
  isFetching: boolean;
  isError: boolean;
  hasData: boolean;
  /** The store (its siteHash) could not be loaded, so promotions never will. */
  storeFailed?: boolean;
  /** The engine threw on the list the backend sent. */
  engineFailed?: boolean;
}): PromotionsStatus {
  if (!state.hasLines) {
    return 'ready';
  }
  if (state.isError || state.engineFailed || (!state.hasStore && state.storeFailed)) {
    return 'error';
  }
  return state.hasStore && state.hasData && !state.isFetching ? 'ready' : 'loading';
}

/**
 * PostMainSaleStatus' promotion fields: each discounted line's promotion id
 * (repeats included, as the web sends them) and the savings in euros.
 */
export const statusPromotions = (map: PromotionMap): { ids: string[]; savings: number } => ({
  ids: Object.values(map).map(promo => promo.id),
  savings: discountTotal(map) / 100,
});
