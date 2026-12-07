import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AppText, Icon } from '../../../components/ui';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radii, spacing, surfaces } from '../../../theme';
import { IN_PROGRESS } from '../copy';
import { useOrdersInProgress } from '../OrderRunnerProvider';
import type { OrderInProgress } from '../orderRules';
import { OrderInProgressRow, type OrderRowActions } from './OrderInProgressRow';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const REFRESH_MS = 30 * 1000;

/** "sent N min ago" moves on by itself. */
export function useNow(intervalMs = REFRESH_MS) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const needsCustomer = (order: OrderInProgress) => order.status === 'rejected' || order.status === 'attention';

/**
 * The customer's orders in progress, above the basket (and after Place
 * order): one row each, with what can be done about it. Opens by itself when
 * an order needs the customer.
 */
export function OrdersInProgressList({ keys }: { keys?: readonly string[] }) {
  const navigation = useNavigation<Navigation>();
  const { orders: all, runner, dismiss, reorder } = useOrdersInProgress();
  const orders = useMemo(() => (keys ? all.filter(order => keys.includes(order.key)) : all), [all, keys]);
  const alert = orders.some(needsCustomer);
  const [expanded, setExpanded] = useState(true);
  const now = useNow();

  useEffect(() => {
    if (alert) {
      setExpanded(true);
    }
  }, [alert]);

  const actions = useMemo<OrderRowActions>(
    () => ({
      onRetry: key => runner.retry(key),
      onReorder: key => {
        reorder(key);
      },
      onDismiss: key => dismiss(key),
      onTrack: () => navigation.navigate('Main', { screen: 'OrdersTab' }),
    }),
    [runner, reorder, dismiss, navigation],
  );
  const toggle = useCallback(() => setExpanded(open => !open), []);

  if (orders.length === 0) {
    return null;
  }

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" onPress={toggle} style={styles.header}>
        <View style={styles.title}>
          <AppText variant="bodyStrong">{IN_PROGRESS.title}</AppText>
          <AppText variant="caption" color="textMuted">
            {IN_PROGRESS.count(orders.length)}
          </AppText>
        </View>
        <View style={expanded ? styles.chevronOpen : undefined}>
          <Icon name="chevronDown" size={18} color={colors.textMuted} />
        </View>
      </Pressable>
      {expanded
        ? orders.map((order, index) => (
            <View key={order.key} style={index > 0 ? styles.divider : undefined}>
              <OrderInProgressRow order={order} now={now} actions={actions} />
            </View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...surfaces.card,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  header: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  title: { flex: 1, gap: spacing.xxs },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
