import { useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useStore } from 'react-redux';

import { ordersFeed } from '../../services/ordersFeed';
import type { AppStore } from '../../store';
import { ordersApi } from './api/ordersApi';
import { createCatchUp } from './ordersCatchUp';

/**
 * Keeps My orders current while a screen that shows them is focused (the list
 * or one order): a new order reloads the list, and so does coming back to the
 * screen, the app to the foreground, or a hub after a drop, for orders placed
 * on the web meanwhile. A new order only counts at a store the customer has
 * ordered from (as the web). Kitchen updates are KitchenUpdates' (app-wide).
 */
export function useOrdersFeed(enabled: boolean, refetch: () => unknown) {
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
          (ordersApi.endpoints.getCustomerOrders.select(undefined)(store.getState()).data?.orders ?? []).map(order => order.siteHash),
        onPlaced: () => {
          refetch();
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
    }, [enabled, refetch, catchUp, store]),
  );
}
