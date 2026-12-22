import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AppText, Icon, type IconName } from '../../../components/ui';
import { colors, radii, shadows, SCREEN_GUTTER, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useOrdersInProgress } from '../../ordersInProgress/OrderRunnerProvider';
import { OrdersInProgressList } from '../../ordersInProgress/components/OrdersInProgressList';
import { ordersCard, orderScreen, type OrdersSummary } from '../../ordersInProgress/orderRules';
import { IN_PROGRESS } from '../../ordersInProgress/copy';
import { t } from '../../../i18n/setup';
import { useKitchenOf } from '../../orders/KitchenUpdates';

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
 * line (where it stands; tapping opens its progress, as the list does). Two
 * or more are the web's pill, "Orders in progress (n)", which opens the list
 * of them above it; choosing an order there opens its progress.
 */
function ActiveOrderBarBase({ bottom }: { bottom: number }) {
  const navigation = useNavigation<Navigation>();
  const { orders, dismiss } = useOrdersInProgress();
  const kitchenOf = useKitchenOf();
  const card = ordersCard(orders, kitchenOf);
  const { height } = useWindowDimensions();

  const single = card?.kind === 'single' ? card.order : null;
  const open = useCallback(() => {
    if (!single) {
      return;
    }
    const screen = orderScreen(single);
    if (screen.name === 'WaitingForRestaurant') {
      navigation.navigate('WaitingForRestaurant', screen.params);
    } else if (screen.name === 'TableOrderSent') {
      navigation.navigate('TableOrderSent', screen.params);
    } else {
      navigation.navigate('LiveOrder', screen.params);
    }
  }, [navigation, single]);
  const dismissAll = useCallback(() => orders.forEach(order => dismiss(order.key)), [orders, dismiss]);

  if (!card) {
    return null;
  }
  if (card.kind === 'multiple') {
    // As on the web: the pill, with the list opening above it.
    return (
      <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
        <OrdersInProgressList opensUpward initiallyOpen={false} maxListHeight={height * 0.55} />
      </View>
    );
  }
  const summary = card.summary;
  const look = LOOK[summary.look];

  return (
    <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('app.checkout.openOrderLabel', { title: summary.title, subtitle: summary.subtitle })}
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
            accessibilityLabel={IN_PROGRESS.actions.dismiss}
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
