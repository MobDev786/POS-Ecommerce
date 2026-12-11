import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { AppText } from './Text';
import { colors, radii, shadows, spacing } from '../../theme';

export type LocatingOverlayProps = { label: string };

const STAGE = 148;
const MAP = 112;
const BAR = 168;

/**
 * Shown over a screen while the phone finds where it is: a round map with a
 * radar sweeping over it, rings rippling out, and a pin bobbing over its
 * shadow, with a bar running under the words. The card springs in over a
 * soft dim and takes the touches until the answer is in. With reduced motion
 * it stays still.
 */
function LocatingOverlayBase({ label }: LocatingOverlayProps) {
  const reduceMotion = useReducedMotion();
  const sweep = useSharedValue(0);
  const ripple = useSharedValue(0);
  const bob = useSharedValue(0);
  const bar = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      return undefined;
    }
    sweep.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.linear }), -1, false);
    ripple.value = withRepeat(withTiming(1, { duration: 2000, easing: Easing.out(Easing.quad) }), -1, false);
    bob.value = withRepeat(withTiming(1, { duration: 650, easing: Easing.inOut(Easing.quad) }), -1, true);
    bar.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) }), -1, false);
    return () => [sweep, ripple, bob, bar].forEach(value => cancelAnimation(value));
  }, [reduceMotion, sweep, ripple, bob, bar]);

  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sweep.value * 360}deg` }] }));
  const pinStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -10 * bob.value }] }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: 0.28 - 0.12 * bob.value,
    transform: [{ scaleX: 1 - 0.35 * bob.value }],
  }));
  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -BAR * 0.45 + bar.value * BAR * 1.45 }],
  }));

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(160)}
      style={styles.backdrop}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite">
      <Animated.View
        entering={reduceMotion ? undefined : ZoomIn.springify().damping(15).stiffness(180)}
        style={styles.card}>
        <View style={styles.stage}>
          <Ring progress={ripple} offset={0} still={reduceMotion} />
          <Ring progress={ripple} offset={0.5} still={reduceMotion} />

          <View style={styles.map}>
            <MapDisc />
            <Animated.View style={[StyleSheet.absoluteFill, sweepStyle]}>
              <Svg width={MAP} height={MAP} viewBox="0 0 112 112">
                <Defs>
                  <LinearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={colors.accent} stopOpacity={0} />
                    <Stop offset="1" stopColor={colors.accent} stopOpacity={0.38} />
                  </LinearGradient>
                </Defs>
                {/* A quarter wedge from the centre, brightest at its leading edge. */}
                <Path d="M56 56 L56 0 A56 56 0 0 1 112 56 Z" fill="url(#sweep)" />
                <Path d="M56 56 L112 56" stroke={colors.accent} strokeOpacity={0.5} strokeWidth={1.5} />
              </Svg>
            </Animated.View>
          </View>

          <Animated.View style={[styles.pinShadow, shadowStyle]} />
          <Animated.View style={[styles.pin, pinStyle]}>
            <Svg width={40} height={48} viewBox="0 0 30 36">
              <Path
                d="M15 1C7.3 1 1 7.1 1 14.7 1 25 15 35 15 35s14-10 14-20.3C29 7.1 22.7 1 15 1Z"
                fill={colors.accent}
                stroke={colors.surface}
                strokeWidth={2}
              />
              <Circle cx={15} cy={14.5} r={5} fill={colors.surface} />
            </Svg>
          </Animated.View>
        </View>

        <AppText variant="h3" align="center">
          {label}
        </AppText>
        <View style={styles.track}>
          <Animated.View style={[styles.runner, reduceMotion ? styles.runnerStill : barStyle]} />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

/** A ring that grows out of the map and fades; half a beat apart, two read as a ripple. */
function Ring({ progress, offset, still }: { progress: SharedValue<number>; offset: number; still: boolean }) {
  const style = useAnimatedStyle(() => {
    const p = (progress.value + offset) % 1;
    return {
      opacity: still ? 0.12 : 0.3 * (1 - p),
      transform: [{ scale: still ? 1.1 : 0.75 + p * 0.6 }],
    };
  });
  return <Animated.View style={[styles.ring, style]} />;
}

/** A few streets, a park and a block, cut round. */
function MapDisc() {
  return (
    <Svg width={MAP} height={MAP} viewBox="0 0 112 112">
      <Defs>
        <ClipPath id="disc">
          <Circle cx={56} cy={56} r={56} />
        </ClipPath>
      </Defs>
      <G clipPath="url(#disc)">
        <Rect width={112} height={112} fill={colors.surfaceMuted} />
        <Rect x={66} y={-6} width={52} height={40} rx={8} fill={colors.successSurface} />
        <Rect x={-6} y={72} width={44} height={46} rx={8} fill={colors.accentSoft} />
        <Path d="M-4 42 H116" stroke={colors.surface} strokeWidth={11} />
        <Path d="M40 -4 V116" stroke={colors.surface} strokeWidth={9} />
        <Path d="M-4 104 L116 8" stroke={colors.surface} strokeWidth={6} />
        <Path d="M78 46 V116" stroke={colors.surface} strokeWidth={5} />
      </G>
      <Circle cx={56} cy={56} r={55} fill="none" stroke={colors.surface} strokeWidth={2} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11, 37, 64, 0.28)',
  },
  card: {
    alignItems: 'center',
    gap: spacing.md,
    minWidth: 248,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.xxl,
    borderRadius: radii.xxl,
    backgroundColor: colors.surface,
    ...shadows.floating,
  },
  stage: { width: STAGE, height: STAGE, alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    width: STAGE,
    height: STAGE,
    borderRadius: STAGE / 2,
    backgroundColor: colors.accent,
  },
  map: {
    width: MAP,
    height: MAP,
    borderRadius: MAP / 2,
    overflow: 'hidden',
    ...shadows.subtle,
  },
  pin: { position: 'absolute', top: STAGE / 2 - 44 },
  pinShadow: {
    position: 'absolute',
    top: STAGE / 2 + 2,
    width: 18,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primaryDark,
  },
  track: {
    width: BAR,
    height: 5,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.accentSurface,
  },
  runner: { width: BAR * 0.45, height: 5, borderRadius: radii.pill, backgroundColor: colors.accent },
  runnerStill: { width: BAR, opacity: 0.5 },
});

export const LocatingOverlay = memo(LocatingOverlayBase);
