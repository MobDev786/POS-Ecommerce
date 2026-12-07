import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AppText, Icon, type IconName } from '../../../components/ui';
import { colors, radii, shadows, SCREEN_GUTTER, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useOrdersInProgress } from '../../ordersInProgress/OrderRunnerProvider';
import { ordersSummary, type OrdersSummary } from '../../ordersInProgress/orderRules';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The card's height, so a list under it can leave room. */
export const ACTIVE_ORDER_BAR_HEIGHT = 84;

const LOOK: Record<OrdersSummary['look'], { icon: IconName; color: string; surface: string }> = {
  waiting: { icon: 'store', color: colors.accent, surface: colors.accentSurface },
  accepted: { icon: 'check', color: colors.success, surface: colors.successSurface },
  alert: { icon: 'bell', color: colors.danger, surface: colors.dangerSurface },
};

/**
 * The orders in progress, pinned above the tab bar on Home, as one line:
 * how many wait for their restaurant, or that one needs the customer.
 * Tapping it opens the basket, where each order has its row.
 */
function ActiveOrderBarBase({ bottom }: { bottom: number }) {
  const navigation = useNavigation<Navigation>();
  const { orders, dismiss } = useOrdersInProgress();
  const summary = ordersSummary(orders);

  const open = useCallback(() => navigation.navigate('Basket'), [navigation]);
  const dismissAll = useCallback(() => orders.forEach(order => dismiss(order.key)), [orders, dismiss]);

  if (!summary) {
    return null;
  }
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
