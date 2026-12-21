import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useStore } from 'react-redux';

import { ordersFeed } from '../../services/ordersFeed';
import { useAppDispatch } from '../../store/hooks';
import type { AppStore } from '../../store';
import { ordersApi } from './api/ordersApi';
import { createCatchUp } from './ordersCatchUp';
import { applyTrackingUpdate } from './trackingUpdates';
import { kitchenNotice } from './orderProgress';
import { statusFromName } from './orderTracking';
import { toastBus } from '../../components/ui/toastBus';

/**
 * Keeps My orders live while a screen that shows them is focused (the list
 * or one order): a new order reloads the list; a tracking update patches the
 * order or item it names, and an update to a whole order also reloads it so
 * its status id catches up with the name. Coming back to the screen, or the
 * app to the foreground, reloads it too, for orders placed on the web meanwhile.
 * A new order only counts at a store the customer has ordered from (as the web).
 */
export function useOrdersFeed(enabled: boolean, refetch: () => unknown) {
  const dispatch = useAppDispatch();
  const store = useStore() as AppStore;
  // One catch-up for the screen's life, so a new refetch does not forget the first visit.
  const latestRefetch = useRef(refetch);
  latestRefetch.current = refetch;
  const catchUp = useRef(createCatchUp(() => latestRefetch.current())).current;

  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        return undefined;
      }
      catchUp.focused();
      const appState = AppState.addEventListener('change', catchUp.appState);
      const stopFeed = ordersFeed.start({
        // Another store's new order is not a reason to reload.
        knownStores: () =>
          (ordersApi.endpoints.getCustomerOrders.select(undefined)(store.getState()).data ?? []).map(order => order.siteHash),
        onPlaced: () => {
          refetch();
        },
        // Patched in place, as the web does: no reload.
        onTracking: update => {
          let applied = false;
          dispatch(
            ordersApi.util.updateQueryData('getCustomerOrders', undefined, draft => {
              applied = applyTrackingUpdate(draft, update);
            }),
          );
          const status = statusFromName(update.statusName);
          if (applied && status) {
            toastBus.show({
              key: `kitchen:${update.siteHash}:${update.orderId}:${update.trackItemId ?? 'all'}:${status}`,
              ...kitchenNotice(status, update.reason),
            });
          }
        },
        // Back after a drop: what happened meanwhile was not replayed.
        onReconnected: () => {
          refetch();
        },
      });
      return () => {
        appState.remove();
        stopFeed();
      };
    }, [enabled, refetch, dispatch, catchUp, store]),
  );
}
