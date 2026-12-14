import type { CategoryVenue } from '../../../features/merchants/api/merchantsApi';
import type { MerchantId, Product } from '../../../types';
import type { OutletDto, StoreDto, StoreWithProductsDto } from '../dto';
import { mapProduct } from './catalogue';
import { stripIdSuffix, text } from './common';
import { mapOutletToMerchant } from './stores';

/**
 * A category page, as the web builds it: one venue per active outlet, each
 * with its first items read on its own, so rows (and the "Browse by category"
 * chips made from their tags) appear as each venue answers.
 */

const isActiveOutlet = (outlet: OutletDto) => outlet.isActive === true && outlet.isDelete !== true;

/** One venue per active outlet; a store with none still gets one, for outlet 0. */
export function categoryVenues(stores: readonly StoreDto[]): CategoryVenue[] {
  return stores.flatMap(store => {
    const active = (store.outlets ?? []).filter(isActiveOutlet);
    const outlets: OutletDto[] = active.length > 0 ? active : [{ storeOutletID: 0 }];
    return outlets.map(outlet => ({
      merchant: mapOutletToMerchant(store, outlet),
      storeRequestID: Number(store.storeRequestID ?? store.storeID ?? 0),
      storeName: text(store.storeName),
      outletName: text(outlet.outletName),
      soleOutlet: active.length <= 1,
    }));
  });
}

/**
 * Every item of every menu category, once each. Items the store switched off
 * are dropped; sold-out ones stay, and the screen decides how to show them.
 */
export function venueProducts(store: StoreWithProductsDto, merchantId: MerchantId): Product[] {
  const seen = new Set<string>();
  return (store.productsByCategory ?? []).flatMap(category =>
    (category.products ?? [])
      .filter(product => product.isActiveOnSale !== false)
      .filter(product => {
        const id = stripIdSuffix(product.productID ?? '');
        return !seen.has(id) && Boolean(seen.add(id));
      })
      .map(product => mapProduct(product, merchantId, false, category.categoryID)),
  );
}

/** An empty single-outlet venue is asked again for outlet 0, where some stores keep their menu. */
export function retriesMainOutlet(found: number, venue: { soleOutlet: boolean; outletID: number }): boolean {
  return found === 0 && venue.soleOutlet && venue.outletID !== 0;
}
