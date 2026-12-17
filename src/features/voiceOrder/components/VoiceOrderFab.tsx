import React, { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '../../../components/ui';
import { colors, SCREEN_GUTTER, shadows, spacing } from '../../../theme';
import { useAppSelector } from '../../../store/hooks';
import { selectBasketSummary } from '../../basket/basketSlice';
import { selectOrdersInProgress } from '../../ordersInProgress/ordersInProgressSlice';
import { ordersSummary } from '../../ordersInProgress/orderRules';
import { t } from '../../../i18n/setup';
import { fabBottom } from '../voiceFab';
import { MicGlyph } from './MicGlyph';
import { voiceColors } from './voiceStyle';

/** How long the "you can order by voice" tip stays up. */
export const TIP_MS = 2000;
const FADE_MS = 200;
const SIZE = 56;

/**
 * The floating mic on a restaurant's menu. A tip beside it says the order can
 * be spoken, for two seconds each time the menu opens, then it is just the mic.
 */
function VoiceOrderFabBase({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { isEmpty } = useAppSelector(selectBasketSummary);
  const pill = Boolean(ordersSummary(useAppSelector(selectOrdersInProgress)));
  const bottom = fabBottom({ base: Math.max(insets.bottom, spacing.sm) + spacing.md, basketBar: !isEmpty, ordersPill: pill });

  const tip = useSharedValue(0);
  const appear = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    appear.value = reduceMotion ? 1 : withTiming(1, { duration: 300, easing: Easing.out(Easing.back(2)) });
    const fade = reduceMotion ? 0 : FADE_MS;
    tip.value = withSequence(
      withDelay(300, withTiming(1, { duration: fade })),
      withDelay(TIP_MS, withTiming(0, { duration: fade })),
    );
  }, [tip, appear, reduceMotion]);

  const tipStyle = useAnimatedStyle(() => ({
    opacity: tip.value,
    transform: [{ translateX: 8 * (1 - tip.value) }],
  }));
  const fabStyle = useAnimatedStyle(() => ({ transform: [{ scale: 0.4 + 0.6 * appear.value }], opacity: appear.value }));

  return (
    <View style={[styles.wrap, { bottom }]} pointerEvents="box-none">
      <Animated.View style={[styles.tip, tipStyle]} pointerEvents="none" importantForAccessibility="no">
        <AppText variant="captionStrong" color="textInverse">
          {t('app.voiceOrder.tooltip')}
        </AppText>
        <View style={styles.pointer} />
      </Animated.View>
      <Animated.View style={fabStyle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('app.voiceOrder.fab')}
          accessibilityHint={t('app.voiceOrder.tooltip')}
          onPress={onPress}
          style={({ pressed }) => [styles.fab, pressed && styles.pressed]}>
          <MicGlyph size={26} color={voiceColors.white} strokeWidth={2.2} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

export const VoiceOrderFab = memo(VoiceOrderFabBase);

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: SCREEN_GUTTER,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  tip: {
    maxWidth: 220,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 14,
    backgroundColor: colors.primary,
    ...shadows.card,
  },
  /** A small diamond on the tip's right edge, pointing at the mic. */
  pointer: {
    position: 'absolute',
    right: -5,
    top: '50%',
    marginTop: -5,
    width: 10,
    height: 10,
    backgroundColor: colors.primary,
    transform: [{ rotate: '45deg' }],
  },
  fab: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: voiceColors.orange,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.floating,
  },
  pressed: { opacity: 0.88 },
});
