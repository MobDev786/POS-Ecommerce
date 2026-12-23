import React, { useCallback, useEffect, useRef } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../../components/ui';
import { spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { formatPrice } from '../../../utils/format';
import { TrackingSummary, TrackingView } from '../../orders/components/TrackingView';
import { CHECKOUT } from '../../ordersInProgress/copy';
import {
  opensLiveOrder,
  tableLiveOrderState,
  tableOrderDoneState,
  tableOrderStage,
  tableOrderSteps,
  tableTrackButton,
  type TableOrderStage,
} from '../tableCheckout';
import { useAppSelector } from '../../../store/hooks';
import { selectOrdersInProgress } from '../../ordersInProgress/ordersInProgressSlice';
import { orderDetailKey } from '../../ordersInProgress/orderRules';
import { t } from '../../../i18n/setup';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * The end of a self-checkout order: it reached the restaurant. Drawn on the
 * same tracking screen as a delivery order and a table booking, so every
 * order the app sends ends the same way. With the order kept on the phone it
 * follows the restaurant's answer: waiting, accepted, or not accepted. Once
 * accepted, the live order takes over: Preparing, Ready, Served.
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

  const liveKey = order && opensLiveOrder(stage) ? orderDetailKey(order) : undefined;
  const done = useCallback(
    () => navigation.reset(liveKey ? tableLiveOrderState(liveKey) : tableOrderDoneState()),
    [navigation, liveKey],
  );

  // Accepted: on to the live order, once the tick has been seen.
  useEffect(() => {
    if (!liveKey) {
      return;
    }
    const timer = setTimeout(() => navigation.reset(tableLiveOrderState(liveKey)), LIVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [liveKey, navigation]);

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
  const track = tableTrackButton(stage);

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
      footer={
        track ? (
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button label={t('checkout.done')} variant="secondary" onPress={done} />
            </View>
            <View style={styles.action}>
              <Button
                label={track === 'track' ? t('inProgress.actions.track') : t('app.orders.waiting')}
                iconRight={track === 'track' ? 'arrowRight' : undefined}
                disabled={track !== 'track'}
                onPress={done}
              />
            </View>
          </View>
        ) : (
          <Button label={t('checkout.done')} onPress={done} />
        )
      }
    />
  );
}

/** How long the accepted order shows before its live order opens. */
const LIVE_AFTER_MS = 2000;

const LOOK: Record<TableOrderStage, { tone: 'success' | 'waiting' | 'danger'; icon: 'check' | 'store' | 'close'; status: () => string }> = {
  sent: { tone: 'success', icon: 'check', status: () => CHECKOUT.flow.sent },
  waiting: { tone: 'waiting', icon: 'store', status: () => CHECKOUT.scenario.waiting.badge },
  accepted: { tone: 'success', icon: 'check', status: () => CHECKOUT.scenario.completed.badge },
  rejected: { tone: 'danger', icon: 'close', status: () => CHECKOUT.scenario.cancelled.badge },
};

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
});
