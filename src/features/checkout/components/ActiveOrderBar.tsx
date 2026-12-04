import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AppText, Icon, type IconName } from '../../../components/ui';
import { colors, radii, shadows, SCREEN_GUTTER, spacing } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { orderSteps, stageForCheckout, type ProgressStage, type StepState } from '../../orders/orderProgress';
import { activeOrderCard, type ActiveOrderCard } from '../activeOrder';
import { activeOrderDismissed, selectCheckout } from '../checkoutSlice';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The card's height, so a list under it can leave room. */
export const ACTIVE_ORDER_BAR_HEIGHT = 84;

const LOOK: Record<ActiveOrderCard['state'], { icon: IconName; color: string; surface: string }> = {
  waiting: { icon: 'store', color: colors.accent, surface: colors.accentSurface },
  accepted: { icon: 'check', color: colors.success, surface: colors.successSurface },
  rejected: { icon: 'close', color: colors.danger, surface: colors.dangerSurface },
  failed: { icon: 'bell', color: colors.danger, surface: colors.dangerSurface },
};

const SEGMENT: Record<StepState, string> = {
  done: colors.success,
  current: colors.accent,
  rejected: colors.danger,
  todo: colors.surfaceMuted,
};

/**
 * The latest delivery order, pinned above the tab bar on Home: waiting for
 * the restaurant, then its answer. Tapping it opens the order's progress.
 */
function ActiveOrderBarBase({ bottom }: { bottom: number }) {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const checkout = useAppSelector(selectCheckout);
  const card = activeOrderCard(checkout);

  const open = useCallback(() => navigation.navigate('WaitingForRestaurant'), [navigation]);
  const dismiss = useCallback(() => dispatch(activeOrderDismissed()), [dispatch]);

  if (!card) {
    return null;
  }

  const look = LOOK[card.state];
  const stage: ProgressStage | null =
    card.state === 'accepted'
      ? 'accepted'
      : card.state === 'rejected'
        ? 'rejected'
        : card.state === 'waiting'
          ? stageForCheckout(checkout)
          : null;

  return (
    <View style={[styles.wrapper, { bottom }]} pointerEvents="box-none">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${card.title}. ${card.subtitle}. Open order`}
        onPress={open}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={[styles.mark, { backgroundColor: look.surface }]}>
          <Icon name={look.icon} size={22} color={look.color} />
        </View>
        <View style={styles.text}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {card.title}
          </AppText>
          {card.subtitle ? (
            <AppText variant="caption" color="textMuted" numberOfLines={1}>
              {card.subtitle}
            </AppText>
          ) : null}
          {stage ? (
            <View style={styles.progress}>
              {orderSteps(stage).map(step => (
                <View key={step.key} style={[styles.segment, { backgroundColor: SEGMENT[step.state] }]} />
              ))}
            </View>
          ) : null}
        </View>
        {card.dismissible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            hitSlop={12}
            onPress={dismiss}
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
  progress: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
  segment: { flex: 1, height: 4, borderRadius: radii.pill },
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
