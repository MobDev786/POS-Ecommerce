import { useCallback, useEffect, useMemo } from 'react';
import { shallowEqual } from 'react-redux';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { merchantsApi, type CategoryVenue, type VenueItems, type VenueItemsArg } from './api/merchantsApi';
import type { VenueRow } from './subCategories';

/** Per venue, what the catalog lets happen (catalogFilter's venuePlan); every venue loads without one. */
export type VenuePlan = readonly ('load' | 'skip' | 'wait')[];

/** What a venue the catalog skipped reads as: loaded, with nothing in it, so it is hidden. */
const SKIPPED: VenueItems = { products: [] };

/** A venue's request: its first items, or its whole menu (`full`, when a tag is picked). */
const argFor = (venue: CategoryVenue, full: boolean): VenueItemsArg => ({
  merchantId: venue.merchant.id,
  soleOutlet: venue.soleOutlet,
  ...(full ? { full: true } : {}),
});

/** What a venue's request that failed outright reads as: no items, never a failed page. */
const FAILED: VenueItems = { products: [] };

/**
 * Asks the venues the plan loads for their items at once and returns the rows
 * as they stand: a row's `items` is undefined until its own answer arrives
 * (or while the plan waits), so rows, and the chips built from them, fill in
 * as each venue answers. A venue the plan skips is asked nothing and has none.
 */
export function useVenueRows(
  venues: readonly CategoryVenue[] | undefined,
  plan?: VenuePlan,
  full = false,
): VenueRow[] {
  const dispatch = useAppDispatch();
  // The plan as one string, so the loads restart only when it changes.
  const planKey = plan?.join(',') ?? '';

  useEffect(() => {
    if (!venues) {
      return undefined;
    }
    const steps = planKey ? planKey.split(',') : [];
    const requests = venues
      .filter((_, index) => (steps[index] ?? 'load') === 'load')
      .map(venue => dispatch(merchantsApi.endpoints.getVenueItems.initiate(argFor(venue, full))));
    return () => requests.forEach(request => request.unsubscribe());
  }, [dispatch, venues, planKey, full]);

  const answers = useAppSelector(
    state =>
      (venues ?? []).map((venue, index) => {
        // While the plan waits, nothing new is asked, but what is already here still shows.
        if (plan?.[index] === 'skip') {
          return SKIPPED;
        }
        const result = merchantsApi.endpoints.getVenueItems.select(argFor(venue, full))(state);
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
export function useRefetchVenueItems(
  venues: readonly CategoryVenue[] | undefined,
  plan?: VenuePlan,
  full = false,
): () => Promise<unknown> {
  const dispatch = useAppDispatch();
  return useCallback(() => {
    const requests = (venues ?? [])
      .filter((_, index) => (plan?.[index] ?? 'load') === 'load')
      .map(venue => dispatch(merchantsApi.endpoints.getVenueItems.initiate(argFor(venue, full), { forceRefetch: true })));
    return Promise.allSettled(requests).finally(() => requests.forEach(request => request.unsubscribe()));
  }, [dispatch, venues, plan, full]);
}
