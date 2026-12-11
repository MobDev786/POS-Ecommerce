import { useCallback, useMemo } from 'react';

import { useAppSelector } from '../../store/hooks';
import { selectBasketStores } from '../basket/basketSlice';
import { useStoreSiteHashes } from '../basket/useStoreSiteHashes';
import { useGetStoresPromotionsQuery } from './api/promotionsApi';
import {
  discountTotal,
  promotionsStatus,
  storesPromotions,
  type PromotionMap,
  type PromotionsStatus,
} from './promotionEngine';

const NO_PROMOTIONS: PromotionMap = {};

export type BasketPromotions = {
  status: PromotionsStatus;
  byLine: PromotionMap;
  discount: number;
  retry: () => void;
};

/**
 * The basket's discounts, worked out as the web does: each store's
 * promotions, loaded for that store and applied to its own lines. `fresh`
 * loads them again on mount (the basket screen, as the web does each time
 * checkout opens); without it the last loaded lists are reused.
 */
export function useBasketPromotions({ fresh = false }: { fresh?: boolean } = {}): BasketPromotions {
  const stores = useAppSelector(selectBasketStores);
  const siteHashes = useStoreSiteHashes();
  const hasLines = stores.length > 0;
  const allKnown = stores.every(store => Boolean(store.siteHash));

  const storesKey = stores.map(store => `${store.merchantId}@${store.siteHash ?? ''}`).join(',');
  const request = useMemo(
    () => ({
      stores: stores.map(store => ({
        merchantId: store.merchantId,
        siteHash: store.siteHash ?? '',
        outletId: store.outletId,
      })),
    }),
    // The stores' identities, not the lines in them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storesKey],
  );
  const skip = !hasLines || !allKnown;
  const query = useGetStoresPromotionsQuery(request, {
    skip,
    refetchOnMountOrArgChange: fresh,
  });

  const priced = useMemo(
    () => (query.data ? storesPromotions(stores, query.data) : {}),
    [query.data, stores],
  );
  const byLine = priced ?? NO_PROMOTIONS;
  const storeFailed = siteHashes.status === 'error';
  const { refetch } = query;
  const retrySiteHashes = siteHashes.retry;
  const retry = useCallback(() => {
    if (storeFailed) {
      retrySiteHashes();
    } else if (!skip) {
      refetch();
    }
  }, [storeFailed, skip, retrySiteHashes, refetch]);

  return {
    status: promotionsStatus({
      hasLines,
      hasStore: allKnown,
      isFetching: query.isFetching,
      isError: query.isError,
      hasData: query.data !== undefined,
      storeFailed,
      engineFailed: priced === null,
    }),
    byLine,
    discount: discountTotal(byLine),
    retry,
  };
}
