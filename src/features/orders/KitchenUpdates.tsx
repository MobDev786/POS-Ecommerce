import { useCallback, useEffect, useRef } from 'react';
import { useStore } from 'react-redux';

import { trackingHub } from '../../services/sharedHub';
import { announce, askNotificationPermission } from '../../services/notifications';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import type { AppStore } from '../../store';
import { selectSession } from '../auth/authSlice';
import { selectOrdersInProgress } from '../ordersInProgress/ordersInProgressSlice';
import type { KitchenOf } from '../ordersInProgress/orderRules';
import { sameOrderKey } from './customerOrder';
import { ordersApi, useGetCustomerOrdersQuery } from './api/ordersApi';
import { kitchenUpdateNotice, wantsKitchenUpdates } from './kitchenNotices';
import { applyTrackingUpdate, findTrackedOrder, parseTrackingUpdated } from './trackingUpdates';

const selectListed = ordersApi.endpoints.getCustomerOrders.select(undefined);

/**
 * The kitchen's updates, app-wide, while an order is going: each patches My
 * orders in place (so the Home card, the list and the live order follow it)
 * and is told to the customer, as a toast in front or a notification behind.
 * The one place kitchen updates are handled, so each is told once.
 */
export function KitchenUpdates() {
  const dispatch = useAppDispatch();
  const store = useStore() as AppStore;
  const session = useAppSelector(selectSession);
  const inProgress = useAppSelector(selectOrdersInProgress);
  const listed = useAppSelector(state => selectListed(state).data);
  const confirmedHere = inProgress.some(order => order.status === 'confirmed');
  // An order confirmed here needs My orders for its kitchen status.
  useGetCustomerOrdersQuery(undefined, { skip: !session || !confirmedHere });
  const live = wantsKitchenUpdates(Boolean(session), inProgress, listed);

  // Leave to notify is asked the first time an order is going.
  const asked = useRef(false);
  useEffect(() => {
    if (live && !asked.current) {
      asked.current = true;
      askNotificationPermission();
    }
  }, [live]);

  useEffect(() => {
    if (!live) {
      return undefined;
    }
    return trackingHub.use({
      events: {
        OrderTrackingUpdated: raw => {
          const update = parseTrackingUpdated(raw);
          if (!update) {
            return;
          }
          const notice = kitchenUpdateNotice(findTrackedOrder(selectListed(store.getState()).data, update), update);
          dispatch(
            ordersApi.util.updateQueryData('getCustomerOrders', undefined, draft => {
              applyTrackingUpdate(draft, update);
            }),
          );
          if (notice) {
            announce(notice);
          }
        },
      },
      // Back after a drop: the hub does not replay what was missed.
      onConnected: first => {
        if (!first) {
          dispatch(ordersApi.endpoints.getCustomerOrders.initiate(undefined, { subscribe: false, forceRefetch: true }));
        }
      },
    });
  }, [live, dispatch, store]);

  return null;
}

/** A confirmed order's kitchen status from My orders, for the Home card. */
export function useKitchenOf(): KitchenOf {
  const listed = useAppSelector(state => selectListed(state).data);
  return useCallback(
    (orderKey: string) => listed?.find(order => sameOrderKey(order.key, orderKey))?.status,
    [listed],
  );
}
