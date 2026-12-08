import React, { memo, useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AppText, Icon, type IconName } from '../../../components/ui';
import { colors, radii, shadows, SCREEN_GUTTER, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useOrdersInProgress } from '../../ordersInProgress/OrderRunnerProvider';
import { OrdersInProgressSheet } from '../../ordersInProgress/components/OrdersInProgressSheet';
import {
  orderDetailKey,
  ordersCard,
  type OrderInProgress,
  type OrdersSummary,
} from '../../ordersInProgress/orderRules';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The card's height, so a list under it can leave room. */
export const ACTIVE_ORDER_BAR_HEIGHT = 84;

const LOOK: Record<OrdersSummary['look'], { icon: IconName; color: string; surface: string }> = {
  waiting: { icon: 'store', color: colors.accent, surface: colors.accentSurface },
  accepted: { icon: 'check', color: colors.success, surface: colors.successSurface },
  alert: { icon: 'bell', color: colors.danger, surface: colors.dangerSurface },
};

/**
 * The orders in progress, pinned above the tab bar on Home. One order is one
 * line (where it stands; tapping opens the basket, where it has its row). Two
 * or more are a small card with their count, which opens the list of them;
 * choosing one there opens its progress.
 */
function ActiveOrderBarBase({ bottom }: { bottom: number }) {
  const navigation = useNavigation<Navigation>();
  const { orders, dismiss } = useOrdersInProgress();
  const card = ordersCard(orders);
  const [listOpen, setListOpen] = useState(false);

  const open = useCallback(() => navigation.navigate('Basket'), [navigation]);
  const dismissAll = useCallback(() => orders.forEach(order => dismiss(order.key)), [orders, dismiss]);
  const openList = useCallback(() => setListOpen(true), []);
  const closeList = useCallback(() => setListOpen(false), []);
  const openOrder = useCallback(
    (order: OrderInProgress) => {
      setListOpen(false);
      navigation.navigate('OrderDetail', { orderKey: orderDetailKey(order) });
    },
    [navigation],
  );

  if (!card) {
    return null;
  }
  if (card.kind === 'multiple') {
    return (
      <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${card.title}: ${card.count}. Open`}
          onPress={openList}
          style={({ pressed }) => [styles.compact, pressed && styles.pressed]}>
          <View style={[styles.count, card.alert && styles.countAlert]}>
            <AppText variant="captionStrong" color="textInverse">
              {card.count}
            </AppText>
          </View>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {card.title}
          </AppText>
          {card.alert ? <Icon name="bell" size={16} color={colors.danger} /> : null}
          <Icon name="chevronRight" size={16} color={colors.textMuted} />
        </Pressable>
        <OrdersInProgressSheet visible={listOpen} orders={orders} onClose={closeList} onOpen={openOrder} />
      </View>
    );
  }
  const summary = card.summary;
  const look = LOOK[summary.look];

  return (
    <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${summary.title}. ${summary.subtitle}. Open`}
        onPress={open}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={[styles.mark, { backgroundColor: look.surface }]}>
          <Icon name={look.icon} size={22} color={look.color} />
        </View>
        <View style={styles.text}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {summary.title}
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {summary.subtitle}
          </AppText>
        </View>
        {summary.dismissible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            hitSlop={12}
            onPress={dismissAll}
            style={styles.close}>
            <Icon name="close" size={16} color={colors.textMuted} />
          </Pressable>
        ) : (
          <Icon name="chevronRight" size={18} color={colors.textMuted} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: SCREEN_GUTTER, right: SCREEN_GUTTER },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: ACTIVE_ORDER_BAR_HEIGHT,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    ...shadows.floating,
  },
  pressed: { opacity: 0.94 },
  compact: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    ...shadows.floating,
  },
  count: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  countAlert: { backgroundColor: colors.danger },
  mark: { width: 44, height: 44, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: spacing.xxs },
  close: {
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
});

export const ActiveOrderBar = memo(ActiveOrderBarBase);
