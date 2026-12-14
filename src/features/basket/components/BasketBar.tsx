import React, { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Icon } from '../../../components/ui';
import { colors, radii, shadows, SCREEN_GUTTER, spacing } from '../../../theme';
import { formatPrice } from '../../../utils';
import { useAppSelector } from '../../../store/hooks';
import { selectBasketSummary } from '../basketSlice';
import { useBasketPromotions } from '../../promotions/useBasketPromotions';
import { selectOrdersInProgress } from '../../ordersInProgress/ordersInProgressSlice';
import { ordersSummary } from '../../ordersInProgress/orderRules';
import { t } from '../../../i18n/setup';

export type BasketBarProps = {
  onPress: () => void;
  /**
   * Lifts the bar above whatever sits below it — pass the tab bar's clearance
   * on a tab screen. Defaults to clearing the gesture bar / nav buttons, which
   * a stack screen needs on its own.
   */
  bottomOffset?: number;
  /** Floats above the bar, in its stack: the table's waiter card. Shown even with an empty basket. */
  accessory?: ReactNode;
};

/**
 * Floating "View basket" bar. Reads the basket itself through a memoised
 * selector rather than taking props, so screens can drop it in anywhere and
 * it re-renders only when the totals actually change.
 */
function BasketBarBase({ onPress, bottomOffset, accessory }: BasketBarProps) {
  const insets = useSafeAreaInsets();
  const summary = useAppSelector(selectBasketSummary);
  const { itemCount, isEmpty } = summary;
  // Net of promotions once they're in; until then the plain total, never a 0 discount.
  const promotions = useBasketPromotions();
  const total = summary.total - (promotions.status === 'ready' ? promotions.discount : 0);

  const orders = useAppSelector(selectOrdersInProgress);
  const inProgress = ordersSummary(orders);

  const bottom = bottomOffset ?? Math.max(insets.bottom, spacing.sm) + spacing.md;

  if (isEmpty && !inProgress) {
    return accessory ? (
      <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
        {accessory}
      </View>
    ) : null;
  }

  // Orders already placed wait in the basket, even when nothing new is in it.
  const pill = inProgress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={inProgress.title}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, inProgress.alert && styles.pillAlert, pressed && styles.pressed]}>
      <Icon name={inProgress.alert ? 'bell' : 'store'} size={14} color={inProgress.alert ? colors.danger : colors.accentPressed} />
      <AppText variant="captionStrong" color={inProgress.alert ? 'danger' : 'text'}>
        {inProgress.title}
      </AppText>
    </Pressable>
  ) : null;

  if (isEmpty) {
    return (
      <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
        {accessory}
        {pill}
      </View>
    );
  }

  return (
    <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
      {accessory}
      {pill}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('app.checkout.viewBasketLabel', { count: itemCount, total: formatPrice(total) })}
        onPress={onPress}
        style={({ pressed }) => [styles.bar, pressed && styles.pressed]}>
        <View style={styles.count}>
          <AppText variant="captionStrong" color="text">
            {itemCount}
          </AppText>
        </View>

        <AppText variant="button" color="textInverse" style={styles.label}>
          {t('app.checkout.viewBasket')}
        </AppText>

        <AppText variant="price" color="textInverse">
          {formatPrice(total)}
        </AppText>
        <Icon name="chevronRight" size={16} color={colors.textInverse} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: SCREEN_GUTTER, right: SCREEN_GUTTER },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: 58,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: colors.primary,
    ...shadows.floating,
  },
  count: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1 },
  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  pillAlert: { backgroundColor: colors.dangerSurface },
  pressed: { opacity: 0.92 },
});

export const BasketBar = memo(BasketBarBase);
