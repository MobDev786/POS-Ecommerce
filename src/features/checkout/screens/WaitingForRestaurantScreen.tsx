import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon } from '../../../components/ui';
import { colors, radii, spacing, surfaces } from '../../../theme';
import { t } from '../../../i18n/setup';
import type { RootStackParamList } from '../../../navigation/types';
import { TrackingView } from '../../orders/components/TrackingView';
import { orderSteps, type ProgressStage } from '../../orders/orderProgress';
import { IN_PROGRESS, storeCopy } from '../../ordersInProgress/copy';
import { basketFlow, merchantFlow } from '../../orders/orderFlow';
import { OrdersInProgressList, useNow } from '../../ordersInProgress/components/OrdersInProgressList';
import { useOrdersInProgress } from '../../ordersInProgress/OrderRunnerProvider';
import {
  orderDetailKey,
  orderIdentity,
  scenarioOf,
  showsOrderList,
  type OrderInProgress,
  type Scenario,
} from '../../ordersInProgress/orderRules';
import { env } from '../../../config/env';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const STAGE: Record<Scenario, ProgressStage> = {
  waiting: 'waiting',
  completing: 'accepted',
  completed: 'confirmed',
  cancelled: 'rejected',
};

/**
 * After Place order: where the orders it created stand (waiting, completing,
 * completed or cancelled, as the web says it). Never blocks: the orders are
 * finished in the background, so the customer can keep shopping.
 */
export function WaitingForRestaurantScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<RootStackParamList, 'WaitingForRestaurant'>>();
  const keys = route.params?.keys;
  const { all } = useOrdersInProgress();
  const orders = useMemo(() => (keys ? all.filter(order => keys.includes(order.key)) : all), [all, keys]);
  const now = useNow();
  const scenario = scenarioOf(orders);
  const flow = basketFlow(orders.map(order => merchantFlow(order.merchantId)));
  const words = storeCopy(flow);
  const copy = words.scenario(scenario);
  const done = scenario === 'completed' || scenario === 'completing';
  const cancelled = scenario === 'cancelled';
  // One confirmed order: it can be followed live from here.
  const tracked = scenario === 'completed' && orders.length === 1 ? orders[0] : null;

  const home = useCallback(
    () => navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'HomeTab' } }] }),
    [navigation],
  );
  const myOrders = useCallback(
    () => navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'OrdersTab' } }] }),
    [navigation],
  );

  // The orders it shows can leave on their own (long finished,
  // or dismissed): then there is nothing to wait for here.
  const hadOrders = useRef(false);
  useEffect(() => {
    if (orders.length > 0) {
      hadOrders.current = true;
    } else if (hadOrders.current) {
      myOrders();
    }
  }, [orders.length, myOrders]);

  return (
    <TrackingView
      tone={cancelled ? 'danger' : done ? 'success' : 'waiting'}
      icon={cancelled ? 'close' : done ? 'check' : 'store'}
      status={copy.badge}
      title={copy.title}
      text={copy.text}
      summary={orders.length === 1 ? <OrderIdentityRow order={orders[0]} /> : undefined}
      steps={orderSteps(STAGE[scenario], flow)}
      note={scenario === 'waiting' ? { icon: 'bell', text: words.keepShopping } : undefined}
      footer={
        <>
          {tracked ? (
            <Button
              label={t('orders.track')}
              iconRight="arrowRight"
              onPress={() => navigation.replace('LiveOrder', { orderKey: orderDetailKey(tracked) })}
            />
          ) : null}
          <Button
            label={IN_PROGRESS.continueShopping}
            variant={tracked ? 'secondary' : 'primary'}
            onPress={home}
          />
          <Button label={IN_PROGRESS.myOrders} variant="ghost" onPress={myOrders} />
        </>
      }>
      {showsOrderList(orders, now, Boolean(env.supportEmail)) ? <OrdersInProgressList keys={keys} /> : null}
    </TrackingView>
  );
}

/** Which order this is: the store it went to and its number. */
function OrderIdentityRow({ order }: { order: OrderInProgress }) {
  const { store, code } = orderIdentity(order);
  return (
    <View style={styles.identity}>
      <View style={styles.identityIcon}>
        <Icon name="store" size={20} color={colors.accentPressed} />
      </View>
      <View style={styles.identityCopy}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {store}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {t('orders.orderNo', { code })}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    ...surfaces.card,
  },
  identityIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
  },
  identityCopy: { flex: 1, gap: 2 },
});
