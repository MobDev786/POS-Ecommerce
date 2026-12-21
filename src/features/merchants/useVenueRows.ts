import { useCallback, useEffect, useMemo } from 'react';
import { shallowEqual } from 'react-redux';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { merchantsApi, type CategoryVenue, type VenueItems, type VenueItemsArg } from './api/merchantsApi';
import type { VenueRow } from './subCategories';

const argFor = (venue: CategoryVenue): VenueItemsArg => ({
  merchantId: venue.merchant.id,
  soleOutlet: venue.soleOutlet,
});

/** What a venue's request that failed outright reads as: no items, never a failed page. */
const FAILED: VenueItems = { products: [] };

/**
 * Asks every venue for its items at once and returns the rows as they stand:
 * a row's `items` is undefined until its own answer arrives, so rows, and the
 * chips built from them, fill in as each venue answers.
 */
export function useVenueRows(venues: readonly CategoryVenue[] | undefined): VenueRow[] {
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!venues) {
      return undefined;
    }
    const requests = venues.map(venue => dispatch(merchantsApi.endpoints.getVenueItems.initiate(argFor(venue))));
    return () => requests.forEach(request => request.unsubscribe());
  }, [dispatch, venues]);

  const answers = useAppSelector(
    state =>
      (venues ?? []).map(venue => {
        const result = merchantsApi.endpoints.getVenueItems.select(argFor(venue))(state);
        return result.isError ? FAILED : result.data;
      }),
    shallowEqual,
  );

  return useMemo(
    () =>
      (venues ?? []).map((venue, index) => {
        const answer = answers[index];
        return {
          venue: answer?.hours ? { ...venue, merchant: { ...venue.merchant, ...answer.hours } } : venue,
          items: answer?.products,
        };
      }),
    [venues, answers],
  );
}

/**
 * For a pull to refresh: asks every venue for its items again, settling when
 * they have all answered.
 */
export function useRefetchVenueItems(venues: readonly CategoryVenue[] | undefined): () => Promise<unknown> {
  const dispatch = useAppDispatch();
  return useCallback(() => {
    const requests = (venues ?? []).map(venue =>
      dispatch(merchantsApi.endpoints.getVenueItems.initiate(argFor(venue), { forceRefetch: true })),
    );
    return Promise.allSettled(requests).finally(() => requests.forEach(request => request.unsubscribe()));
  }, [dispatch, venues]);
}
