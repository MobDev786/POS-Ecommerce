import React, { memo, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, radii } from '../../theme';

export type SkeletonProps = {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: ViewStyle;
};

/** How wide the light band is, and how long it takes to cross the screen. */
const BAND = 160;
const SWEEP_MS = 1300;

/** The light band: clear, then a soft white, then clear again. */
const Shine = memo(function ShineBand() {
  return (
    <Svg width={BAND} height="100%">
      <Defs>
        <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={colors.surface} stopOpacity={0} />
          <Stop offset="0.5" stopColor={colors.surface} stopOpacity={0.7} />
          <Stop offset="1" stopColor={colors.surface} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width={BAND} height="100%" fill="url(#shine)" />
    </Svg>
  );
});

/**
 * Loading placeholder with a light sweeping across it. Every block sweeps the
 * width of the screen at the same pace, so a page of them shines together
 * rather than each at its own speed. Runs on the UI thread via Reanimated, so
 * a busy JS thread never stutters it; with Reduce Motion on, it stays still.
 */
function SkeletonBase({ width = '100%', height = 16, radius = radii.sm, style }: SkeletonProps) {
  const reduceMotion = useReducedMotion();
  const { width: screenWidth } = useWindowDimensions();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!reduceMotion) {
      progress.value = withRepeat(
        withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.quad) }),
        -1,
        false,
      );
    }
  }, [progress, reduceMotion]);

  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: -BAND + progress.value * (screenWidth + BAND) }],
  }));

  return (
    <View style={[styles.base, { width, height, borderRadius: radius }, style]}>
      {reduceMotion ? null : (
        <Animated.View style={[styles.band, sweep]}>
          <Shine />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  band: { position: 'absolute', top: 0, bottom: 0, left: 0, width: BAND },
});

export const Skeleton = memo(SkeletonBase);
