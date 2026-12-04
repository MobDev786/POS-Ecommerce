import { useCallback, useMemo } from 'react';

import { decodeMerchantId } from '../../services/remote/mappers/common';
import { useAppSelector } from '../../store/hooks';
import { selectBasket } from '../basket/basketSlice';
import { selectActiveTable } from '../dineIn/dineInSlice';
import { useGetMerchantQuery } from '../merchants/api/merchantsApi';
import { useGetPromotionsQuery } from './api/promotionsApi';
import {
  discountTotal,
  promotionsStatus,
  safeBasketPromotions,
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
 * The basket's discounts, worked out as the web does. `fresh` loads the
 * store's promotions again on mount (the basket screen, as the web does each
 * time checkout opens); without it the last loaded list is reused.
 */
export function useBasketPromotions({ fresh = false }: { fresh?: boolean } = {}): BasketPromotions {
  const basket = useAppSelector(selectBasket);
  const table = useAppSelector(state => selectActiveTable(state));
  const merchantId = basket.merchantId;
  const tableHash = table && table.merchantId === merchantId ? table.siteHash : undefined;

  const merchantQuery = useGetMerchantQuery(merchantId ?? ('' as never), {
    skip: !merchantId || Boolean(tableHash),
  });
  const siteHash = tableHash ?? merchantQuery.data?.siteHash;
  const outletId = merchantId ? decodeMerchantId(merchantId).outletID : 0;
  const hasLines = basket.lines.length > 0;

  const query = useGetPromotionsQuery(
    { siteHash: siteHash ?? '', outletId },
    { skip: !hasLines || !siteHash, refetchOnMountOrArgChange: fresh },
  );

  const priced = useMemo(
    () => (query.data ? safeBasketPromotions(basket.lines, query.data, outletId) : {}),
    [query.data, basket.lines, outletId],
  );
  const byLine = priced ?? NO_PROMOTIONS;
  const storeFailed = !tableHash && merchantQuery.isError;
  const { refetch: refetchMerchant } = merchantQuery;
  const { refetch: refetchPromotions } = query;
  const retry = useCallback(() => {
    if (storeFailed) {
      refetchMerchant();
    } else {
      refetchPromotions();
    }
  }, [storeFailed, refetchMerchant, refetchPromotions]);

  return {
    status: promotionsStatus({
      hasLines,
      hasStore: Boolean(siteHash),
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
