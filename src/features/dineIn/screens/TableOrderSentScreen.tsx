import React, { useCallback, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../../components/ui';
import type { RootStackParamList } from '../../../navigation/types';
import { formatPrice } from '../../../utils/format';
import { TrackingSummary, TrackingView } from '../../orders/components/TrackingView';
import { CHECKOUT } from '../../ordersInProgress/copy';
import { tableOrderDoneState, tableOrderSteps } from '../tableCheckout';
import { t } from '../../../i18n/setup';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * The end of a self-checkout order: it reached the restaurant. Drawn on the
 * same tracking screen as a delivery order and a table booking, so every
 * order the app sends ends the same way.
 */
export function TableOrderSentScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'TableOrderSent'>>();
  const restaurant = params.restaurantName;
  const table = t('callWaiter.table', { table: params.tableId });

  const done = useCallback(() => navigation.reset(tableOrderDoneState()), [navigation]);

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
      tone="success"
      icon="check"
      status={CHECKOUT.flow.sent}
      title={t('app.dineIn.orderSentTitle', { table: params.tableId })}
      text={t('app.dineIn.orderSentMessage', { restaurant })}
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
      steps={tableOrderSteps({
        sent: CHECKOUT.flow.sent,
        preparing: CHECKOUT.flow.preparing,
        served: t('app.dineIn.stepServed'),
      })}
      footer={<Button label={t('checkout.done')} onPress={done} />}
    />
  );
}
