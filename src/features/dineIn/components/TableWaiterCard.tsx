import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { AppText, Button, Icon, IconButton, type IconName } from '../../../components/ui';
import { colors, radii, shadows, spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import { waiterCardState, type WaiterCardState } from '../tableWelcome';
import { useTableWaiter } from '../tableWaiterContext';

const LOOK: Record<Exclude<WaiterCardState, 'hidden'>, { icon: IconName; color: string; surface: string }> = {
  onTheWay: { icon: 'check', color: colors.success, surface: colors.successSurface },
  again: { icon: 'bell', color: colors.accentPressed, surface: colors.accentSurface },
  calling: { icon: 'bell', color: colors.accentPressed, surface: colors.accentSurface },
  error: { icon: 'bell', color: colors.danger, surface: colors.dangerSurface },
};

/**
 * Floats over the menu once a waiter is called: a countdown while the waiter
 * comes, so the diner keeps choosing (to order through the waiter or check
 * out themselves), then a way to call again. Sits in the basket bar's stack.
 */
export function TableWaiterCard() {
  const waiter = useTableWaiter();
  // The call whose card was closed; a new call brings the card back.
  const [dismissedUntil, setDismissedUntil] = useState(0);

  if (!waiter) {
    return null;
  }
  const state = waiterCardState({
    isOnTheWay: waiter.isOnTheWay,
    hasLapsedCall: waiter.hasLapsedCall,
    isCalling: waiter.isCalling,
    error: waiter.error,
    dismissed: waiter.until > 0 && dismissedUntil === waiter.until,
  });
  if (state === 'hidden') {
    return null;
  }

  const look = LOOK[state];
  const copy = {
    onTheWay: { title: t('callWaiter.onTheWay'), body: t('callWaiter.onTheWayHint') },
    again: { title: t('callWaiter.callOption'), body: t('app.callWaiter.callAgainHint') },
    calling: { title: t('callWaiter.sending'), body: t('callWaiter.sendingHint') },
    error: { title: t('callWaiter.errorTitle'), body: waiter.error ?? '' },
  }[state];
  const progress = waiter.totalSeconds > 0 ? waiter.secondsLeft / waiter.totalSeconds : 0;

  return (
    <Animated.View
      entering={FadeInDown.duration(260)}
      exiting={FadeOutDown.duration(200)}
      style={styles.card}
      accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: look.surface }]}>
          <Icon name={look.icon} size={20} color={look.color} />
        </View>
        <View style={styles.copy}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {copy.title}
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={2}>
            {copy.body}
          </AppText>
        </View>

        {state === 'onTheWay' ? (
          <View style={styles.timer}>
            <AppText variant="captionStrong" color="success">
              {t('app.callWaiter.seconds', { seconds: waiter.secondsLeft })}
            </AppText>
          </View>
        ) : null}
        {state === 'calling' ? <ActivityIndicator color={colors.accent} /> : null}
        {state === 'again' || state === 'error' ? (
          <>
            <Button
              label={state === 'again' ? t('app.callWaiter.callAgain') : t('callWaiter.retry')}
              size="sm"
              fullWidth={false}
              onPress={waiter.call}
            />
            <IconButton
              name="close"
              size={32}
              accessibilityLabel={t('callWaiter.close')}
              onPress={() => setDismissedUntil(waiter.until)}
            />
          </>
        ) : null}
      </View>

      {state === 'onTheWay' ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.sm,
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    ...shadows.floating,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  timer: {
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    alignItems: 'center',
    backgroundColor: colors.successSurface,
  },
  track: { height: 4, borderRadius: radii.pill, backgroundColor: colors.successSurface, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.success },
});
