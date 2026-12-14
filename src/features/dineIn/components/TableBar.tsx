import React, { memo, useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AppText, Icon } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import type { WaiterChip } from '../tableWelcome';
import { waiterDrain } from '../waiterCooldown';

export type TableBarProps = {
  tableId: number;
  /** Where the waiter call stands, and its countdown. */
  waiter: { chip: WaiterChip; secondsLeft: number; totalSeconds: number; endsAt: number };
  onOpenChoices: () => void;
  onCallWaiter: () => void;
  onLeave: () => void;
};

/**
 * A strip on the restaurant screen while the customer is at a table: which
 * table, a waiter shortcut (shown whenever there is a table, as on the web),
 * and a way to leave the table. Once a waiter is called the shortcut keeps
 * the time, so nothing covers the menu: a draining countdown, then Call again.
 */
function TableBarBase({
  tableId,
  waiter,
  onOpenChoices,
  onCallWaiter,
  onLeave,
}: TableBarProps) {
  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('app.dineIn.tableBarLabel', { table: tableId })}
        onPress={onOpenChoices}
        style={styles.table}>
        <Icon name="store" size={18} color={colors.accent} filled />
        <AppText variant="bodyStrong">{t('callWaiter.table', { table: tableId })}</AppText>
      </Pressable>

      <WaiterButton waiter={waiter} onPress={onCallWaiter} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('app.dineIn.leaveTable')}
        hitSlop={8}
        onPress={onLeave}
        style={({ pressed }) => [styles.chip, pressed && styles.dim]}>
        <AppText variant="captionStrong" color="textMuted">
          {t('app.dineIn.leave')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: SCREEN_GUTTER,
    marginVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  table: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  /** The time left, as a band draining from right to left behind the label. */
  drain: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    transformOrigin: 'left',
    backgroundColor: colors.success,
    opacity: 0.16,
  },
  dim: { opacity: 0.6 },
});

const CHIP_LOOK: Record<WaiterChip, { surface: string; ink: string; tone: 'text' | 'success' | 'accent' }> = {
  idle: { surface: colors.background, ink: colors.text, tone: 'text' },
  calling: { surface: colors.background, ink: colors.text, tone: 'text' },
  onTheWay: { surface: colors.successSurface, ink: colors.success, tone: 'success' },
  again: { surface: colors.accentSurface, ink: colors.accentPressed, tone: 'accent' },
};

function WaiterButton({ waiter, onPress }: { waiter: TableBarProps['waiter']; onPress: () => void }) {
  const { chip, secondsLeft, totalSeconds, endsAt } = waiter;
  const look = CHIP_LOOK[chip];
  const busy = chip === 'calling' || chip === 'onTheWay';
  const label = {
    idle: t('app.callWaiter.callTheWaiter'),
    calling: t('callWaiter.sending'),
    onTheWay: t('app.callWaiter.onTheWayBar', { seconds: secondsLeft }),
    again: t('app.callWaiter.callAgain'),
  }[chip];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={chip === 'onTheWay' ? `${t('callWaiter.onTheWay')}. ${label}` : label}
      accessibilityState={{ disabled: busy }}
      accessibilityLiveRegion="polite"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { backgroundColor: look.surface }, pressed && styles.dim]}>
      {chip === 'onTheWay' ? <DrainBand endsAt={endsAt} totalMs={totalSeconds * 1000} /> : null}
      {chip === 'calling' ? (
        <ActivityIndicator size="small" color={colors.accent} />
      ) : (
        <Icon name={chip === 'onTheWay' ? 'check' : 'bell'} size={15} color={look.ink} />
      )}
      <AppText variant="captionStrong" color={look.tone}>
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * The time left, gliding to empty on the UI thread from the exact end time,
 * rather than stepping with the once-a-second label.
 */
function DrainBand({ endsAt, totalMs }: { endsAt: number; totalMs: number }) {
  const fill = useSharedValue(waiterDrain(endsAt, Date.now(), totalMs).from);

  useEffect(() => {
    const { from, msLeft } = waiterDrain(endsAt, Date.now(), totalMs);
    fill.value = from;
    fill.value = withTiming(0, { duration: msLeft, easing: Easing.linear });
    return () => cancelAnimation(fill);
  }, [endsAt, totalMs, fill]);

  const band = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));

  return <Animated.View pointerEvents="none" style={[styles.drain, band]} />;
}

export const TableBar = memo(TableBarBase);
