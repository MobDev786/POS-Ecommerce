import React, { memo, useEffect } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import type { CoinIcon } from '../../tableWelcome';
import { EASE, keyframes, useLoop } from './motion';

/** Lucide (ISC) line glyphs, as the web draws them, on their 24 grid. */
const GLYPHS = {
  bell: [
    'M3 20a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1Z',
    'M20 16a8 8 0 1 0-16 0',
    'M12 4v4',
    'M10 4h4',
  ],
  cutlery: [
    'm16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8',
    'M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7',
    'm2.1 21.8 6.4-6.3',
    'm19 5-7 7',
  ],
  retry: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
} as const;

const AnimatedPath = Animated.createAnimatedComponent(Path);

function Glyph({ paths, size, color }: { paths: readonly string[]; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {paths.map(d => (
        <Path
          key={d}
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}

/** Still most of the time, then rings: swings about its top (50% / 15%). */
const BELL_STOPS = [0, 0.7, 0.74, 0.78, 0.82, 0.86, 0.9, 1];
const BELL_ANGLES = [0, 0, -16, 14, -10, 7, -3, 0];

function Bell({ size, color, motion }: IconProps) {
  const ring = useLoop(4500, { enabled: motion, delay: 1400 });
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${keyframes(ring.value, BELL_STOPS, BELL_ANGLES, EASE.inOut)}deg` }],
  }));
  return (
    <Animated.View renderToHardwareTextureAndroid style={[styles.bellPivot, style]}>
      <Glyph paths={GLYPHS.bell} size={size} color={color} />
    </Animated.View>
  );
}

const CUTLERY_STOPS = [0, 0.78, 0.84, 0.9, 0.95, 1];
const CUTLERY_ANGLES = [0, 0, -12, 10, -4, 0];

function Cutlery({ size, color, motion }: IconProps) {
  const tilt = useLoop(5000, { enabled: motion, delay: 2200 });
  const style = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${keyframes(tilt.value, CUTLERY_STOPS, CUTLERY_ANGLES, EASE.inOut)}deg` },
    ],
  }));
  return (
    <Animated.View renderToHardwareTextureAndroid style={style}>
      <Glyph paths={GLYPHS.cutlery} size={size} color={color} />
    </Animated.View>
  );
}

/** Pops in (.55 → 1.12 → 1) while its stroke draws itself. */
const TICK_LENGTH = 24;

function Tick({ size, color, motion }: IconProps) {
  const pop = useSharedValue(motion ? 0 : 1);
  const draw = useSharedValue(motion ? 0 : 1);

  useEffect(() => {
    if (!motion) {
      pop.value = 1;
      draw.value = 1;
      return;
    }
    pop.value = withTiming(1, { duration: 550, easing: EASE.linear });
    draw.value = withDelay(150, withTiming(1, { duration: 500, easing: EASE.draw }));
    // Plays once, when the coin turns green.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: keyframes(pop.value, [0, 0.6, 1], [0.55, 1.12, 1], EASE.spring) }],
  }));
  const stroke = useAnimatedProps(() => ({
    strokeDashoffset: TICK_LENGTH * (1 - draw.value),
  }));

  return (
    <Animated.View style={style}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <AnimatedPath
          d="M20 6 9 17l-5-5"
          fill="none"
          stroke={color}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={TICK_LENGTH}
          animatedProps={stroke}
        />
      </Svg>
    </Animated.View>
  );
}

type IconProps = { size: number; color: string; motion: boolean };

function CoinGlyphBase({ icon, size, color, motion }: IconProps & { icon: CoinIcon }) {
  switch (icon) {
    case 'spinner':
      return <ActivityIndicator color={color} size={size > 34 ? 'large' : 'small'} />;
    case 'bell':
      return <Bell size={size} color={color} motion={motion} />;
    case 'cutlery':
      return <Cutlery size={size} color={color} motion={motion} />;
    case 'tick':
      return <Tick size={size} color={color} motion={motion} />;
    case 'retry':
      return <Glyph paths={GLYPHS.retry} size={size} color={color} />;
  }
}

export const CoinGlyph = memo(CoinGlyphBase);

const styles = StyleSheet.create({ bellPivot: { transformOrigin: '50% 15%' } });

/** Lucide circle-alert, for the error box. */
export function AlertGlyph({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10} fill="none" stroke={color} strokeWidth={2} />
      <Path d="M12 8v4M12 16h.01" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}
