import { useCallback, useEffect, useState } from 'react';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import type { MerchantId } from '../../types';
import { merchantsApi } from '../merchants/api/merchantsApi';
import { selectBasketStores, storeSiteHashResolved } from './basketSlice';

export type SiteHashesStatus = 'ready' | 'loading' | 'error';

/**
 * Every store in the basket needs its siteHash: promotions, the sale and the
 * order hub all name the store by it. Lines carry it from when they were
 * added; a line saved before that has none, so the store is looked up once
 * and the basket remembers it.
 */
export function useStoreSiteHashes(): { status: SiteHashesStatus; retry: () => void } {
  const dispatch = useAppDispatch();
  const stores = useAppSelector(selectBasketStores);
  const missing = stores
    .filter(store => store.merchantId && !store.siteHash)
    .map(store => store.merchantId)
    .join(',');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!missing) {
      return;
    }
    let live = true;
    setFailed(false);
    Promise.all(
      missing.split(',').map(async id => {
        const merchantId = id as MerchantId;
        const detail = await dispatch(
          merchantsApi.endpoints.getMerchant.initiate(merchantId, { subscribe: false }),
        ).unwrap();
        if (!detail.siteHash) {
          throw new Error('This store has no siteHash.');
        }
        dispatch(storeSiteHashResolved({ merchantId, siteHash: detail.siteHash }));
      }),
    ).catch(() => {
      if (live) {
        setFailed(true);
      }
    });
    return () => {
      live = false;
    };
  }, [missing, attempt, dispatch]);

  const retry = useCallback(() => setAttempt(count => count + 1), []);
  return { status: !missing ? 'ready' : failed ? 'error' : 'loading', retry };
}
