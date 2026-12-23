import React from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { colors, radii } from '../../../theme';
import { EASE } from '../../dineIn/components/welcome/motion';

/** The stage every order scene is drawn on. */
export const SCENE_W = 160;
export const SCENE_H = 130;
const HALO = 120;

/** The kraft brown of a paper bag or a wooden board: a colour that isn't the app's own. */
export const KRAFT = { paper: '#D9B68A', fold: '#C9A06F', inside: '#A87E50', crease: '#9C7448' } as const;

/**
 * 0 → 1 across [from, to], eased; held at either end. The easing has no
 * default: a worklet can't see a default parameter's outside value.
 */
export function span(p: number, from: number, to: number, ease: (t: number) => number): number {
  'worklet';
  return ease(Math.min(1, Math.max(0, (p - from) / (to - from))));
}

/** The soft disc behind every scene, breathing in and out. */
export function Halo({ breath }: { breath: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + 0.08 * breath.value }],
    opacity: 0.75 + 0.25 * breath.value,
  }));
  return <Animated.View style={[styles.halo, style]} />;
}

/** A four-point star that twinkles twice from `at` on the scene's clock. */
export function Sparkle({ left, top, size, at, p }: { left: number; top: number; size: number; at: number; p: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = span(p.value, at, at + 0.2, EASE.linear);
    const peak = t <= 0 || t >= 1 ? 0 : Math.abs(Math.sin(t * Math.PI * 2));
    return { opacity: peak, transform: [{ scale: 0.3 + 0.7 * peak }, { rotate: `${t * 180}deg` }] };
  });
  return (
    <Animated.View style={[styles.sparkle, { left, top, width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z" fill={colors.accentBright} />
      </Svg>
    </Animated.View>
  );
}

/**
 * A wisp of steam: rises, sways and fades on its own loop (`rise`, 0..1),
 * as strong as `heat` (0..1) says.
 */
export function Wisp({
  x,
  top,
  rise,
  heat,
}: {
  x: number;
  top: number;
  rise: SharedValue<number>;
  heat: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const r = rise.value;
    return {
      opacity: heat.value * (r < 0.25 ? r / 0.25 : 1 - (r - 0.25) / 0.75),
      transform: [{ translateY: -22 * r }, { translateX: Math.sin(r * Math.PI * 2) * 2.5 }, { scale: 0.8 + 0.4 * r }],
    };
  });
  return (
    <Animated.View style={[styles.wisp, { left: x - 6, top }, style]}>
      <Svg width={12} height={26} viewBox="0 0 12 26">
        <Path d="M6 25 C1 19 11 15 6 9 C3 5 8 3 6 1" stroke={colors.accentBright} strokeWidth={2.4} strokeLinecap="round" fill="none" />
      </Svg>
    </Animated.View>
  );
}

export const sceneStyles = StyleSheet.create({
  stage: { width: SCENE_W, height: SCENE_H, alignSelf: 'center' },
  counter: {
    position: 'absolute',
    left: 8,
    top: 104,
    width: SCENE_W - 16,
    height: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryDark,
  },
  ripple: {
    position: 'absolute',
    left: (SCENE_W - HALO) / 2,
    top: 12,
    width: HALO,
    height: HALO,
    borderRadius: radii.pill,
    borderWidth: 3,
    borderColor: colors.accent,
  },
});

const styles = StyleSheet.create({
  halo: {
    position: 'absolute',
    left: (SCENE_W - HALO) / 2,
    top: 12,
    width: HALO,
    height: HALO,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  sparkle: { position: 'absolute' },
  wisp: { position: 'absolute', width: 12, height: 26 },
});
