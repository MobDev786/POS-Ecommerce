import React, { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useStore } from 'react-redux';

import { toastBus } from '../../components/ui/toastBus';
import { orderHub } from '../../services/orderHub';
import { useAppSelector } from '../../store/hooks';
import type { AppStore } from '../../store';
import { selectSession } from '../auth/authSlice';
import { linesRestored } from '../basket/basketSlice';
import { checkoutApi } from '../checkout/api/checkoutApi';
import { ordersApi } from '../orders/api/ordersApi';
import { IN_PROGRESS } from './copy';
import { createOrderRunner, type OrderRunner } from './orderRunner';
import { orderDismissed, selectOpenOrders, selectOrdersInProgress, selectOrdersOnCard } from './ordersInProgressSlice';
import { expiresIn, restoreLines } from './orderRules';

const OrderRunnerContext = createContext<OrderRunner | null>(null);

const EXPIRY_CHECK_MS = 30 * 1000;

/**
 * Mounted once at the root: creates the order runner with the real hub, API
 * and store, starts it, keeps its connection in step with the orders, and
 * catches up when the app comes back to the foreground.
 */
export function OrderRunnerProvider({ children }: { children: ReactNode }) {
  const store = useStore() as AppStore;

  const runner = useMemo(
    () =>
      createOrderRunner({
        getOrders: () => store.getState().ordersInProgress.orders,
        dispatch: action => store.dispatch(action as never),
        saveDelivery: async order => {
          const answer = await store
            .dispatch(
              checkoutApi.endpoints.saveDelivery.initiate(
                { salesOrderID: order.salesOrderID, delivery: order.delivery ?? {} },
                { track: false },
              ),
            )
            .unwrap();
          if (!answer.saved) {
            throw new Error(answer.message || 'Delivery details could not be saved.');
          }
        },
        pay: async order => {
          await store
            .dispatch(
              checkoutApi.endpoints.addPayment.initiate(
                { siteHash: order.siteHash, salesOrderID: order.salesOrderID, total: order.total },
                { track: false },
              ),
            )
            .unwrap();
        },
        postStatus: async (order, statusId) => {
          await store
            .dispatch(
              checkoutApi.endpoints.postStatus.initiate(
                {
                  siteHash: order.siteHash,
                  order: { salesOrderID: order.salesOrderID, outletEnc: order.outletEnc, total: order.total },
                  statusId,
                  // As the web: the order's promotion ids, and its discount as TotalSavings.
                  promotions: { ids: order.promoCodeIDs ?? [], savings: order.discount },
                },
                { track: false },
              ),
            )
            .unwrap();
        },
        salesLogs: async () => {
          const { orders } = await store
            .dispatch(ordersApi.endpoints.getCustomerOrders.initiate(undefined, { subscribe: false, forceRefetch: true }))
            .unwrap();
          return orders.map(order => ({ orderId: order.orderId, siteHash: order.siteHash, statusId: order.statusId }));
        },
        ordersChanged: () => {
          if (selectSession(store.getState())) {
            store.dispatch(ordersApi.util.invalidateTags(['Order']));
          }
        },
        isSignedIn: () => Boolean(selectSession(store.getState())),
        hub: orderHub,
        toast: toast => toastBus.show(toast),
        now: () => Date.now(),
      }),
    [store],
  );

  useEffect(() => {
    runner.start();
    return () => runner.stop();
  }, [runner]);

  // Dismissing, reordering or a finished order can end the need to listen.
  const orders = useAppSelector(selectOrdersInProgress);
  useEffect(() => {
    runner.sync();
  }, [orders, runner]);

  // An order the restaurant hasn't answered in 5 minutes is timed out;
  // checked every 30 seconds while one waits.
  const waiting = expiresIn(orders, Date.now()) !== null;
  useEffect(() => {
    if (!waiting) {
      return;
    }
    runner.expire();
    const timer = setInterval(() => runner.expire(), EXPIRY_CHECK_MS);
    return () => clearInterval(timer);
  }, [waiting, runner]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        runner.resume();
      }
    });
    return () => subscription.remove();
  }, [runner]);

  return <OrderRunnerContext.Provider value={runner}>{children}</OrderRunnerContext.Provider>;
}

/** The orders in progress and what can be done with them. */
export function useOrdersInProgress() {
  const runner = useContext(OrderRunnerContext);
  if (!runner) {
    throw new Error('useOrdersInProgress must be used inside OrderRunnerProvider');
  }
  const store = useStore() as AppStore;
  // Shown on the card and pill; `all` still holds accepted ones, for the
  // waiting screen that saw them accepted.
  const orders = useAppSelector(selectOrdersOnCard);
  const all = useAppSelector(selectOrdersInProgress);
  const openOrders = useAppSelector(selectOpenOrders);

  const dismiss = useCallback((key: string) => store.dispatch(orderDismissed(key)), [store]);

  /** "Add items to basket": the not-accepted order's lines go back, next to what is there. */
  const reorder = useCallback(
    (key: string) => {
      const order = store.getState().ordersInProgress.orders.find(candidate => candidate.key === key);
      const lines = order ? restoreLines(order) : [];
      if (lines.length === 0) {
        return false;
      }
      store.dispatch(linesRestored({ lines }));
      store.dispatch(orderDismissed(key));
      toastBus.show({
        key: `order:${key}:reorder:${Date.now()}`,
        type: 'success',
        title: IN_PROGRESS.toast.reorderedTitle,
        message: IN_PROGRESS.toast.reorderedMessage,
      });
      return true;
    },
    [store],
  );

  return { runner, orders, all, openOrders, dismiss, reorder };
}
