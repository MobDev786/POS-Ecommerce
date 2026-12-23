import type { SearchResults } from '../../../features/merchants/api/merchantsApi';
import type { Merchant, MerchantId, Product } from '../../../types';
import type { StoreDto, StoreWithProductsDto } from '../dto';
import { mapStoreToMerchantDetail } from './catalogue';
import { decodeMerchantId } from './common';
import { mapStoresToMerchants } from './stores';

/**
 * Search across every outlet's catalogue.
 *
 * The app reads each outlet's catalogue (GetAllStoresWithProducts, the call
 * its store page makes) and matches on the phone. The server's product
 * catalog (SearchProducts) only narrows which outlets are read (`include`). Closed outlets stay in: they are shown, marked
 * closed, and their items cannot be added to the basket.
 */

export type SearchEntry = { merchant: Merchant; products: readonly Product[] };

/** Stores listed, and matching items shown per store. */
export const SEARCH_LIMITS = { stores: 20, itemsPerStore: 10 } as const;

const words = (value: string): string[] =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[\s\-_,.;:!?&/()'"+*|]+/)
    .filter(Boolean);

/** True when every word of `term` starts a word of `value`: "ice" finds "Ice Cream", not "Rice". */
export function matchesTerm(value: string, term: string): boolean {
  const wanted = words(term);
  if (wanted.length === 0) {
    return false;
  }
  const have = words(value);
  return wanted.every(part => have.some(word => word.startsWith(part)));
}

/**
 * Matching items grouped under the store that sells them, so the shopper sees
 * who offers each one. A store whose name matches is listed even when none of
 * its items do. Open stores first; among them, more matching items first.
 */
export function searchCatalogue(entries: readonly SearchEntry[], term: string): SearchResults {
  if (words(term).length === 0) {
    return { stores: [] };
  }

  const stores = entries.flatMap(({ merchant, products }) => {
    const matching = products.filter(item => matchesTerm(item.name, term) || matchesTerm(item.description, term));
    const nameMatches = matchesTerm(merchant.name, term) || merchant.tags.some(tag => matchesTerm(tag, term));
    return matching.length > 0 || nameMatches ? [{ merchant, products: matching }] : [];
  });

  return {
    stores: [...stores]
      .sort(
        (a, b) =>
          Number(b.merchant.isOpen) - Number(a.merchant.isOpen) || b.products.length - a.products.length,
      )
      .slice(0, SEARCH_LIMITS.stores)
      .map(store => ({ ...store, products: store.products.slice(0, SEARCH_LIMITS.itemsPerStore) })),
  };
}

export type CatalogueFetcher = (
  merchantId: MerchantId,
  outletID: number,
) => Promise<StoreWithProductsDto | undefined>;

/**
 * One entry per active outlet: its name from the outlet list, whether it is
 * open from its own catalogue's hours, and its sellable items. An outlet whose
 * catalogue fails is left out; if every one fails, the first error is thrown.
 * With `include`, only the outlets it passes are read; the rest are left out.
 */
export async function buildSearchEntries(
  stores: readonly StoreDto[],
  fetchCatalogue: CatalogueFetcher,
  include?: (merchant: Merchant) => boolean,
): Promise<SearchEntry[]> {
  const listed = mapStoresToMerchants(stores).filter(merchant => !include || include(merchant));

  const settled = await Promise.allSettled(
    listed.map(async (merchant): Promise<SearchEntry | null> => {
      const { outletID } = decodeMerchantId(merchant.id);
      const catalogue = await fetchCatalogue(merchant.id, outletID);
      if (!catalogue) {
        return null;
      }

      const detail = mapStoreToMerchantDetail(catalogue, merchant.id, outletID);
      const seen = new Set<string>();
      const products = detail.sections
        .flatMap(section => section.products)
        .filter(item => !seen.has(item.id) && Boolean(seen.add(item.id)));

      return {
        merchant: {
          ...merchant,
          isOpen: detail.merchant.isOpen,
          closesAt: detail.merchant.closesAt,
          opensAt: detail.merchant.opensAt,
          opensToday: detail.merchant.opensToday,
        },
        products,
      };
    }),
  );

  const entries = settled.flatMap(result => (result.status === 'fulfilled' && result.value ? [result.value] : []));
  const failure = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected');

  if (entries.length === 0 && failure) {
    throw failure.reason;
  }
  return entries;
}
