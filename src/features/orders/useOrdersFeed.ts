import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import { ordersFeed } from '../../services/ordersFeed';
import { useAppDispatch } from '../../store/hooks';
import { ordersApi } from './api/ordersApi';
import { applyTrackingUpdate, changesWholeOrder } from './trackingUpdates';

/**
 * Keeps My orders live while a screen that shows them is focused (the list
 * or one order): a new order reloads the list; a tracking update patches the
 * order or item it names, and an update to a whole order also reloads it so
 * its status id catches up with the name.
 */
export function useOrdersFeed(enabled: boolean, refetch: () => unknown) {
  const dispatch = useAppDispatch();

  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        return undefined;
      }
      return ordersFeed.start({
        onPlaced: () => {
          refetch();
        },
        onTracking: update => {
          dispatch(
            ordersApi.util.updateQueryData('getCustomerOrders', undefined, draft => {
              applyTrackingUpdate(draft, update);
            }),
          );
          if (changesWholeOrder(update)) {
            refetch();
          }
        },
      });
    }, [enabled, refetch, dispatch]),
  );
}
