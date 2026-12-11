import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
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

import { AppText, Button, Icon } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import { colors, radii, shadows, spacing } from '../../../theme';
import type { LocateCardState } from '../locateAddress';

const MAP = 64;

export type LocateCardProps = {
  state: LocateCardState;
  onPress: () => void;
};

/**
 * Fills this form in from where you are, right here: a short explanation
 * beside a small drawn map, and a button that does it. Nothing leaves the
 * screen. Once a spot is saved the pin turns green and the button eases to a
 * quieter "use it again".
 */
export function LocateCard({ state, onPress }: LocateCardProps) {
  const found = state === 'found';
  const locating = state === 'locating';

  return (
    <View style={[styles.card, found && styles.cardFound]}>
      <View style={styles.top}>
        <MapArt found={found} />
        <View style={styles.copy}>
          <AppText variant="h3" numberOfLines={2}>
            {t('app.addresses.locateTitle')}
          </AppText>
          <View style={styles.subtitleRow}>
            {found ? <Icon name="check" size={14} color={colors.success} /> : null}
            <AppText variant="caption" color={found ? 'success' : 'textMuted'} style={styles.flex}>
              {found ? t('app.addresses.savedWithLocation') : t('app.addresses.locateMessage')}
            </AppText>
          </View>
        </View>
      </View>
      <Button
        label={locating ? t('checkout.gettingLocation') : t('checkout.useLocation')}
        variant={found ? 'soft' : 'primary'}
        size="md"
        iconLeft="navigation"
        loading={locating}
        onPress={onPress}
        accessibilityHint={t('app.addresses.locateMessage')}
      />
    </View>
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
        <Svg width={24} height={29} viewBox="0 0 30 36">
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
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.accentSoft,
    backgroundColor: colors.surface,
    ...shadows.subtle,
  },
  cardFound: { borderColor: colors.successSurface },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  map: { width: MAP, height: MAP, borderRadius: radii.lg, overflow: 'hidden' },
  pinWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingBottom: 6 },
  pulse: {
    position: 'absolute',
    top: MAP / 2 - 21,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
  },
  copy: { flex: 1, gap: spacing.xs },
  subtitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
});
