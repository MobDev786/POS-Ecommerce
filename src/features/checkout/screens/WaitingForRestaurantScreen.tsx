import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Button } from '../../../components/ui';
import type { RootStackParamList } from '../../../navigation/types';
import { TrackingView } from '../../orders/components/TrackingView';
import { orderSteps, type ProgressStage } from '../../orders/orderProgress';
import { CHECKOUT, IN_PROGRESS } from '../../ordersInProgress/copy';
import { OrdersInProgressList, useNow } from '../../ordersInProgress/components/OrdersInProgressList';
import { useOrdersInProgress } from '../../ordersInProgress/OrderRunnerProvider';
import { scenarioOf, showsOrderList, type Scenario } from '../../ordersInProgress/orderRules';
import { env } from '../../../config/env';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const STAGE: Record<Scenario, ProgressStage> = {
  waiting: 'waiting',
  completing: 'accepted',
  completed: 'accepted',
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
  const { orders: all } = useOrdersInProgress();
  const orders = useMemo(() => (keys ? all.filter(order => keys.includes(order.key)) : all), [all, keys]);
  const now = useNow();
  const scenario = scenarioOf(orders);
  const copy = CHECKOUT.scenario[scenario];
  const done = scenario === 'completed' || scenario === 'completing';
  const cancelled = scenario === 'cancelled';

  const home = useCallback(
    () => navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'HomeTab' } }] }),
    [navigation],
  );
  const myOrders = useCallback(
    () => navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'OrdersTab' } }] }),
    [navigation],
  );

  // The orders it shows can leave on their own (unanswered for 15 minutes,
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
      steps={orderSteps(STAGE[scenario])}
      note={scenario === 'waiting' ? { icon: 'bell', text: IN_PROGRESS.keepShopping } : undefined}
      footer={
        <>
          <Button label={IN_PROGRESS.continueShopping} onPress={home} />
          <Button label={IN_PROGRESS.myOrders} variant="ghost" onPress={myOrders} />
        </>
      }>
      {showsOrderList(orders, now, Boolean(env.supportEmail)) ? <OrdersInProgressList keys={keys} /> : null}
    </TrackingView>
  );
}
