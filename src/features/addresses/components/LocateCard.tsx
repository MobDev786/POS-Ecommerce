import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { AppText, Icon } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import { colors, radii, shadows, spacing } from '../../../theme';
import type { LocateCardState } from '../locateAddress';

const MAP = 84;

export type LocateCardProps = {
  state: LocateCardState;
  onPress: () => void;
};

/**
 * "Use my current location" as a card with a small drawn map: the pin pulses
 * while it is ready to find you, and turns green with a tick once this address
 * holds a spot. Tapping again finds you afresh.
 */
export function LocateCard({ state, onPress }: LocateCardProps) {
  const found = state === 'found';
  const title = state === 'locating' ? t('checkout.gettingLocation') : t('checkout.useLocation');
  const subtitle = found ? t('app.addresses.savedWithLocation') : t('app.addresses.locateMessage');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{ busy: state === 'locating', disabled: state === 'locating' }}
      disabled={state === 'locating'}
      onPress={onPress}
      style={({ pressed }) => [styles.card, found && styles.cardFound, pressed && styles.pressed]}>
      <MapArt found={found} />
      <View style={styles.copy}>
        <AppText variant="h3" numberOfLines={2}>
          {title}
        </AppText>
        <View style={styles.subtitleRow}>
          {found ? <Icon name="check" size={14} color={colors.success} /> : null}
          <AppText variant="caption" color={found ? 'success' : 'textMuted'} style={styles.flex}>
            {subtitle}
          </AppText>
        </View>
      </View>
      <View style={[styles.go, found && styles.goFound]}>
        <Icon name={found ? 'pin' : 'chevronRight'} size={18} color={found ? colors.success : colors.accentPressed} />
      </View>
    </Pressable>
  );
}

/** A few streets, a park and a block, with the pin in the middle. */
function MapArt({ found }: { found: boolean }) {
  const pinColor = found ? colors.success : colors.accent;
  return (
    <View style={styles.map}>
      <Svg width={MAP} height={MAP} viewBox="0 0 84 84">
        <Rect width={84} height={84} fill={colors.surfaceMuted} />
        <Rect x={50} y={-4} width={40} height={30} rx={6} fill={colors.successSurface} />
        <Rect x={-6} y={54} width={30} height={36} rx={6} fill={colors.accentSoft} />
        <Path d="M-4 32 H88" stroke={colors.surface} strokeWidth={9} />
        <Path d="M30 -4 V88" stroke={colors.surface} strokeWidth={7} />
        <Path d="M-4 78 L88 6" stroke={colors.surface} strokeWidth={5} />
        <Path d="M58 34 V88" stroke={colors.surface} strokeWidth={4} />
      </Svg>
      <View style={styles.pinWrap} pointerEvents="none">
        {found ? null : <Pulse />}
        <Svg width={30} height={36} viewBox="0 0 30 36">
          <Path
            d="M15 1C7.3 1 1 7.1 1 14.7 1 25 15 35 15 35s14-10 14-20.3C29 7.1 22.7 1 15 1Z"
            fill={pinColor}
            stroke={colors.surface}
            strokeWidth={2}
          />
          <Circle cx={15} cy={14.5} r={5} fill={colors.surface} />
        </Svg>
      </View>
    </View>
  );
}

/** A ring that grows and fades under the pin; still when motion is reduced. */
function Pulse() {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!reduceMotion) {
      progress.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
    }
    return () => cancelAnimation(progress);
  }, [reduceMotion, progress]);

  const ring = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0.25 : 0.45 * (1 - progress.value),
    transform: [{ scale: reduceMotion ? 1 : 0.4 + progress.value * 1.1 }],
  }));

  return <Animated.View style={[styles.pulse, ring]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.md,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.accentSoft,
    backgroundColor: colors.surface,
    ...shadows.subtle,
  },
  cardFound: { borderColor: colors.successSurface },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  map: { width: MAP, height: MAP, borderRadius: radii.lg, overflow: 'hidden' },
  pinWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingBottom: 8 },
  pulse: {
    position: 'absolute',
    top: MAP / 2 - 26,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
  },
  copy: { flex: 1, gap: spacing.xs },
  subtitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  go: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSurface,
  },
  goFound: { backgroundColor: colors.successSurface },
});
