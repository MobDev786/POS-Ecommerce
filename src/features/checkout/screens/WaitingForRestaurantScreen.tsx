import React, { useCallback, useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { Screen } from '../../../components/layout';
import { AppText, Badge, Button, Icon } from '../../../components/ui';
import { colors, radii, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { OrderTimeline } from '../../orders/components/OrderTimeline';
import { orderSteps, type ProgressStage } from '../../orders/orderProgress';
import { CHECKOUT, IN_PROGRESS } from '../../ordersInProgress/copy';
import { OrdersInProgressList } from '../../ordersInProgress/components/OrdersInProgressList';
import { useOrdersInProgress } from '../../ordersInProgress/OrderRunnerProvider';
import { scenarioOf, type Scenario } from '../../ordersInProgress/orderRules';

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

  return (
    <Screen gutter>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, done && styles.heroDone, cancelled && styles.heroCancelled]}>
          <Icon
            name={cancelled ? 'close' : done ? 'check' : 'store'}
            size={40}
            color={cancelled ? colors.danger : done ? colors.success : colors.accent}
          />
        </View>
        <Badge label={copy.badge} tone={cancelled ? 'danger' : done ? 'success' : 'accent'} style={styles.badge} />
        <AppText variant="h2" align="center">
          {copy.title}
        </AppText>
        <AppText variant="body" color="textMuted" align="center">
          {copy.text}
        </AppText>
        <View style={styles.details}>
          <OrderTimeline steps={orderSteps(STAGE[scenario])} />
          <OrdersInProgressList keys={keys} />
        </View>
        {scenario === 'waiting' ? (
          <View style={styles.note}>
            <Icon name="bell" size={16} color={colors.accent} />
            <AppText variant="caption" color="textMuted" style={styles.noteText}>
              {IN_PROGRESS.keepShopping}
            </AppText>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button label={IN_PROGRESS.continueShopping} onPress={home} />
        <Button label={IN_PROGRESS.myOrders} variant="ghost" onPress={myOrders} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  hero: {
    width: 96,
    height: 96,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.accentSoft,
  },
  heroDone: { backgroundColor: colors.successSurface, borderColor: colors.success, borderStyle: 'solid' },
  heroCancelled: { backgroundColor: colors.dangerSurface, borderColor: colors.danger, borderStyle: 'solid' },
  badge: { alignSelf: 'center' },
  details: { alignSelf: 'stretch', gap: spacing.xl, marginTop: spacing.md },
  note: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  noteText: { flex: 1 },
  footer: { gap: spacing.sm, marginBottom: spacing.xl },
});
