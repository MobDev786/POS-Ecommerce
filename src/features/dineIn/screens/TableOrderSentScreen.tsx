import React, { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../../components/ui';
import type { RootStackParamList } from '../../../navigation/types';
import { formatPrice } from '../../../utils/format';
import { TrackingSummary, TrackingView } from '../../orders/components/TrackingView';
import { CHECKOUT } from '../../ordersInProgress/copy';
import {
  leavesForHome,
  tableOrderCompletedState,
  tableOrderDoneState,
  tableOrderStage,
  tableOrderSteps,
  type TableOrderStage,
} from '../tableCheckout';
import { useAppSelector } from '../../../store/hooks';
import { selectOrdersInProgress } from '../../ordersInProgress/ordersInProgressSlice';
import { t } from '../../../i18n/setup';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * The end of a self-checkout order: it reached the restaurant. Drawn on the
 * same tracking screen as a delivery order and a table booking, so every
 * order the app sends ends the same way. With the order kept on the phone it
 * follows the restaurant's answer: waiting, accepted, or not accepted.
 */
export function TableOrderSentScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'TableOrderSent'>>();
  const restaurant = params.restaurantName;
  const tableNumber = params.tableNumber ?? params.tableId;
  const table = t('callWaiter.table', { table: tableNumber });
  const orders = useAppSelector(selectOrdersInProgress);
  const order = params.orderKey ? orders.find(candidate => candidate.key === params.orderKey) : undefined;
  // Followed, then gone: nobody accepted it in 5 minutes and it left the phone.
  const followed = useRef(false);
  if (order) {
    followed.current = true;
  }
  const stage: TableOrderStage = !order && followed.current ? 'rejected' : tableOrderStage(order);
  const look = LOOK[stage];

  const completed = leavesForHome(stage);
  const done = useCallback(
    () => navigation.reset(completed ? tableOrderCompletedState() : tableOrderDoneState()),
    [navigation, completed],
  );

  // Completed: the table is over (the runner cleared it), so home, once the tick has been seen.
  useEffect(() => {
    if (!completed) {
      return;
    }
    const timer = setTimeout(() => navigation.reset(tableOrderCompletedState()), HOME_AFTER_MS);
    return () => clearTimeout(timer);
  }, [completed, navigation]);

  // Back leaves the way Done does: the order is sent, there is no basket to return to.
  const doneRef = useRef(done);
  doneRef.current = done;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      doneRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  const items = t('orders.items', { count: params.itemCount });

  return (
    <TrackingView
      tone={look.tone}
      icon={look.icon}
      status={look.status()}
      title={stage === 'rejected' ? CHECKOUT.scenario.cancelled.title : t('app.dineIn.orderSentTitle', { table: tableNumber })}
      text={
        stage === 'waiting'
          ? CHECKOUT.scenario.waiting.text
          : stage === 'rejected'
            ? CHECKOUT.scenario.cancelled.text
            : t('app.dineIn.orderSentMessage', { restaurant })
      }
      header={{ eyebrow: table, title: restaurant, onClose: done, closeLabel: t('checkout.done') }}
      summary={
        <TrackingSummary
          rows={[
            { icon: 'store', text: table, strong: true },
            {
              icon: 'bag',
              text: params.total != null ? `${items} · ${formatPrice(params.total)}` : items,
            },
          ]}
          reference={params.reference ? { label: t('tracking.order'), value: params.reference } : undefined}
        />
      }
      steps={tableOrderSteps(
        {
          sent: CHECKOUT.flow.sent,
          accepted: CHECKOUT.flow.accepted,
          rejected: t('app.orders.rejected'),
          preparing: CHECKOUT.flow.preparing,
          served: t('app.dineIn.stepServed'),
        },
        stage,
      )}
      footer={<Button label={t('checkout.done')} onPress={done} />}
    />
  );
}

/** How long the completed order shows before the customer is taken home. */
const HOME_AFTER_MS = 2000;

const LOOK: Record<TableOrderStage, { tone: 'success' | 'waiting' | 'danger'; icon: 'check' | 'store' | 'close'; status: () => string }> = {
  sent: { tone: 'success', icon: 'check', status: () => CHECKOUT.flow.sent },
  waiting: { tone: 'waiting', icon: 'store', status: () => CHECKOUT.scenario.waiting.badge },
  accepted: { tone: 'success', icon: 'check', status: () => CHECKOUT.scenario.completed.badge },
  rejected: { tone: 'danger', icon: 'close', status: () => CHECKOUT.scenario.cancelled.badge },
};
