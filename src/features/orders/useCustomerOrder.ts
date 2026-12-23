import { useEffect, useMemo, useState } from 'react';

import { useAppSelector } from '../../store/hooks';
import { selectSession } from '../auth/authSlice';
import { ordersApi, useGetCustomerOrdersQuery } from './api/ordersApi';
import { sameOrderKey, type CustomerOrder } from './customerOrder';
import { orderDetailView } from './orderProgress';
import { useOrdersFeed } from './useOrdersFeed';
import { selectOrdersInProgress } from '../ordersInProgress/ordersInProgressSlice';
import { findLocalAccepted, localAcceptedOrder } from '../ordersInProgress/orderRules';

/** Reloads of the list for an order it lacks, and the wait between them. */
const MISSING_RELOADS = 5;
const MISSING_RELOAD_MS = 3000;

/**
 * One of My orders by its key, from the list the Orders tab loaded (or an
 * older page it loaded as it scrolled), kept live by the order hubs while the
 * screen is open.
 */
export function useCustomerOrder(orderKey: string): {
  order: CustomerOrder | undefined;
  view: 'order' | 'loading' | 'missing';
} {
  const session = useAppSelector(selectSession);
  const { firstPageOrder, loaded, refetch } = useGetCustomerOrdersQuery(undefined, {
    skip: !session,
    selectFromResult: ({ data, isSuccess, isError }) => ({
      firstPageOrder: data?.orders.find(candidate => sameOrderKey(candidate.key, orderKey)),
      // Without a session there is no list to wait for.
      loaded: isSuccess || isError || !session,
    }),
  });
  useOrdersFeed(Boolean(session), refetch);
  const olderOrder = useAppSelector(state =>
    ordersApi.endpoints.getOlderCustomerOrders
      .select(2)(state)
      .data?.orders.find(candidate => sameOrderKey(candidate.key, orderKey)),
  );
  // Accepted here but not (yet) in GetSalesLogs: the app's own copy, which
  // the kitchen updates keep moving, until the server lists it.
  const local = useAppSelector(state => findLocalAccepted(selectOrdersInProgress(state), orderKey));
  const localOrder = useMemo(() => (local ? localAcceptedOrder(local) : undefined), [local]);
  const order = firstPageOrder ?? olderOrder ?? localOrder;

  // Not in the list loaded before (accepted a moment ago, or the server is a
  // little behind): reload it, a few times, before calling the order gone.
  const [searches, setSearches] = useState(0);
  const lacking = Boolean(session) && loaded && !order;
  const searching = lacking && searches < MISSING_RELOADS;
  useEffect(() => {
    if (!searching) {
      return;
    }
    const timer = setTimeout(
      () => {
        setSearches(count => count + 1);
        refetch();
      },
      searches === 0 ? 0 : MISSING_RELOAD_MS,
    );
    return () => clearTimeout(timer);
  }, [searching, searches, refetch]);

  return { order, view: orderDetailView({ found: Boolean(order), loaded, searching }) };
}
